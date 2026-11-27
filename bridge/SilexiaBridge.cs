using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.Drawing.Imaging;
using System.IO;
using System.Runtime.InteropServices;
using System.Text;
using System.Threading;

// Silexia Studio - Native Win32 Window Capture + JPEG Streamer + SendInput Bridge
// Streams length-prefixed JPEG frames to stdout ([4-byte big-endian len][jpeg bytes])
// Receives newline-delimited commands on stdin:
//   CFG <fps> <quality> <maxW> <maxH> <pid>
//   KD <vk>       (key down)
//   KU <vk>       (key up)
//   MM <dx> <dy>  (relative mouse move -> triggers WM_INPUT Raw Input in pxty64fix!)
//   MB <btn> <0|1>(mouse button 0=left 1=right 2=middle)
//   MW <delta>    (mouse wheel)
//   FOCUS         (bring game window to foreground)
//   QUIT

class SilexiaBridge
{
    [DllImport("user32.dll")] static extern bool GetClientRect(IntPtr hWnd, out RECT lpRect);
    [DllImport("user32.dll")] static extern bool ClientToScreen(IntPtr hWnd, ref POINT lpPoint);
    [DllImport("user32.dll")] static extern bool PrintWindow(IntPtr hwnd, IntPtr hdcBlt, uint nFlags);
    [DllImport("user32.dll")] static extern bool IsWindow(IntPtr hWnd);
    [DllImport("user32.dll")] static extern bool IsWindowVisible(IntPtr hWnd);
    [DllImport("user32.dll")] static extern bool IsIconic(IntPtr hWnd);
    [DllImport("user32.dll")] static extern bool SetForegroundWindow(IntPtr hWnd);
    [DllImport("user32.dll")] static extern IntPtr GetForegroundWindow();
    [DllImport("user32.dll")] static extern IntPtr GetAncestor(IntPtr hWnd, uint gaFlags);
    const uint GA_ROOT = 2;
    [DllImport("user32.dll")] static extern bool ShowWindow(IntPtr hWnd, int nCmdShow);
    [DllImport("user32.dll")] static extern int GetWindowText(IntPtr hWnd, StringBuilder lpString, int nMaxCount);
    [DllImport("user32.dll")] static extern int GetWindowTextLength(IntPtr hWnd);
    [DllImport("user32.dll")] static extern uint GetWindowThreadProcessId(IntPtr hWnd, out uint lpdwProcessId);
    [DllImport("user32.dll")] static extern bool EnumWindows(EnumWindowsProc enumProc, IntPtr lParam);
    [DllImport("user32.dll")] static extern uint MapVirtualKey(uint uCode, uint uMapType);
    [DllImport("user32.dll")] static extern uint SendInput(uint nInputs, INPUT[] pInputs, int cbSize);
    [DllImport("user32.dll")] static extern IntPtr GetDC(IntPtr hWnd);
    [DllImport("user32.dll")] static extern int ReleaseDC(IntPtr hWnd, IntPtr hDC);
    [DllImport("gdi32.dll")] static extern bool BitBlt(IntPtr hdcDest, int xDest, int yDest, int width, int height, IntPtr hdcSrc, int xSrc, int ySrc, int rop);

    delegate bool EnumWindowsProc(IntPtr hWnd, IntPtr lParam);

    const uint PW_CLIENTONLY = 0x00000001;
    const uint PW_RENDERFULLCONTENT = 0x00000002;
    const int SRCCOPY = 0x00CC0020;

    const uint INPUT_MOUSE = 0;
    const uint INPUT_KEYBOARD = 1;
    const uint KEYEVENTF_EXTENDEDKEY = 0x0001;
    const uint KEYEVENTF_KEYUP = 0x0002;
    const uint KEYEVENTF_SCANCODE = 0x0008;

    const uint MOUSEEVENTF_MOVE = 0x0001;
    const uint MOUSEEVENTF_LEFTDOWN = 0x0002;
    const uint MOUSEEVENTF_LEFTUP = 0x0004;
    const uint MOUSEEVENTF_RIGHTDOWN = 0x0008;
    const uint MOUSEEVENTF_RIGHTUP = 0x0010;
    const uint MOUSEEVENTF_MIDDLEDOWN = 0x0020;
    const uint MOUSEEVENTF_MIDDLEUP = 0x0040;
    const uint MOUSEEVENTF_WHEEL = 0x0800;

    [StructLayout(LayoutKind.Sequential)] struct RECT { public int Left, Top, Right, Bottom; }
    [StructLayout(LayoutKind.Sequential)] struct POINT { public int X, Y; }

    [StructLayout(LayoutKind.Sequential)]
    struct INPUT
    {
        public uint type;
        public InputUnion u;
    }

    [StructLayout(LayoutKind.Explicit)]
    struct InputUnion
    {
        [FieldOffset(0)] public MOUSEINPUT mi;
        [FieldOffset(0)] public KEYBDINPUT ki;
        [FieldOffset(0)] public HARDWAREINPUT hi;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct MOUSEINPUT
    {
        public int dx;
        public int dy;
        public uint mouseData;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct KEYBDINPUT
    {
        public ushort wVk;
        public ushort wScan;
        public uint dwFlags;
        public uint time;
        public IntPtr dwExtraInfo;
    }

    [StructLayout(LayoutKind.Sequential)]
    struct HARDWAREINPUT
    {
        public uint uMsg;
        public ushort wParamL;
        public ushort wParamH;
    }

    static volatile bool running = true;
    static volatile int targetFps = 30;
    static volatile int jpegQuality = 84;
    static volatile int maxWidth = 1280;
    static volatile int maxHeight = 720;
    static volatile int targetPid = 0;
    static IntPtr cachedHwnd = IntPtr.Zero;

    // ── Input safety ────────────────────────────────────────────────────────
    // SILEXIA_FOCUS_ONLY=1 (default) : only inject while the game window is the foreground window.
    // SILEXIA_FOCUS_ONLY=0           : legacy behaviour (inject regardless of focus).
    // SILEXIA_FOCUS_MODE=drop (default) : discard input while the game is not focused.
    // SILEXIA_FOCUS_MODE=activate       : try to bring the game to the front first; discard if that fails.
    // SILEXIA_INPUT_IDLE_MS=3000 (default) : no input command for this long => treat as "no client"
    //                                         and release every key/button still held. 0 disables.
    // Optional stdin command (backwards compatible, server may never send it):
    //   CLIENTS <n>   n == 0 pauses injection and releases held keys; n > 0 resumes.
    static bool focusOnly = true;
    static bool focusActivate = false;
    static int inputIdleMs = 3000;
    static volatile int clientCount = -1;          // -1 = unknown (server never reported)
    static long lastInputTick = 0;
    static readonly object inputLock = new object();
    static readonly System.Collections.Generic.HashSet<ushort> heldKeys = new System.Collections.Generic.HashSet<ushort>();
    static readonly System.Collections.Generic.HashSet<int> heldButtons = new System.Collections.Generic.HashSet<int>();
    static readonly System.Collections.Generic.Dictionary<string, int> dropCounts = new System.Collections.Generic.Dictionary<string, int>();

    static void LoadInputSafetyConfig()
    {
        string v = Environment.GetEnvironmentVariable("SILEXIA_FOCUS_ONLY");
        if (v != null) focusOnly = !(v.Trim() == "0" || v.Trim().Equals("false", StringComparison.OrdinalIgnoreCase));
        string m = Environment.GetEnvironmentVariable("SILEXIA_FOCUS_MODE");
        if (m != null) focusActivate = m.Trim().Equals("activate", StringComparison.OrdinalIgnoreCase);
        string idle = Environment.GetEnvironmentVariable("SILEXIA_INPUT_IDLE_MS");
        int parsed;
        if (idle != null && int.TryParse(idle.Trim(), out parsed)) inputIdleMs = Math.Max(0, parsed);
        LogStat(string.Format("{{\"type\":\"inputcfg\",\"focusOnly\":{0},\"mode\":\"{1}\",\"idleMs\":{2}}}",
            focusOnly ? "true" : "false", focusActivate ? "activate" : "drop", inputIdleMs));
    }

    static bool IsGameForeground(IntPtr game)
    {
        if (game == IntPtr.Zero) return false;
        IntPtr fg = GetForegroundWindow();
        if (fg == IntPtr.Zero) return false;
        if (fg == game) return true;
        IntPtr root = GetAncestor(fg, GA_ROOT);
        if (root == game || root == GetAncestor(game, GA_ROOT)) return true;
        if (targetPid != 0)
        {
            uint pid;
            GetWindowThreadProcessId(fg, out pid);
            if (pid == (uint)targetPid) return true;
        }
        return false;
    }

    // Returns null when injection is allowed, otherwise the discard reason.
    static string CheckInjectAllowed()
    {
        if (clientCount == 0) return "no_client";
        if (!focusOnly) return null;
        IntPtr game = FindGameWindow();
        if (game == IntPtr.Zero) return "game_window_not_found";
        if (IsGameForeground(game)) return null;
        if (focusActivate)
        {
            if (IsIconic(game)) ShowWindow(game, 9); // SW_RESTORE
            SetForegroundWindow(game);
            Thread.Sleep(15);
            if (IsGameForeground(game)) return null;
            return "activate_failed";
        }
        return "game_not_foreground";
    }

    static void CountDrop(string reason, string cmd)
    {
        string key = reason + "|" + cmd;
        lock (dropCounts)
        {
            int n;
            dropCounts.TryGetValue(key, out n);
            dropCounts[key] = n + 1;
        }
    }

    // Emits one log line per (reason, command) with the number of discards since the last flush.
    static void FlushDropLog()
    {
        lock (dropCounts)
        {
            foreach (var kv in dropCounts)
            {
                string[] p = kv.Key.Split('|');
                LogStat(string.Format("{{\"type\":\"inputdrop\",\"reason\":\"{0}\",\"cmd\":\"{1}\",\"count\":{2}}}", p[0], p[1], kv.Value));
            }
            dropCounts.Clear();
        }
    }

    // Releases every key/button this bridge pressed, so nothing stays stuck system-wide.
    static void ReleaseAllHeld(string reason)
    {
        lock (inputLock)
        {
            if (heldKeys.Count == 0 && heldButtons.Count == 0) return;
            foreach (ushort vk in heldKeys) InjectKey(vk, false);
            foreach (int b in heldButtons) InjectMouseButton(b, false);
            LogStat(string.Format("{{\"type\":\"inputrelease\",\"reason\":\"{0}\",\"keys\":{1},\"buttons\":{2}}}", reason, heldKeys.Count, heldButtons.Count));
            heldKeys.Clear();
            heldButtons.Clear();
        }
    }

    static void HandleInputCommand(string cmd, string[] parts)
    {
        Interlocked.Exchange(ref lastInputTick, Environment.TickCount);
        lock (inputLock)
        {
            // Releases of keys/buttons we pressed are always delivered: dropping them would leave
            // a modifier (Alt, Ctrl, Shift…) logically held for whatever window is in front.
            if (cmd == "KU")
            {
                ushort vk = ushort.Parse(parts[1]);
                if (heldKeys.Remove(vk)) InjectKey(vk, false);
                return;
            }
            if (cmd == "MB" && parts[2] != "1")
            {
                int b = int.Parse(parts[1]);
                if (heldButtons.Remove(b)) InjectMouseButton(b, false);
                return;
            }

            string reason = CheckInjectAllowed();
            if (reason != null)
            {
                CountDrop(reason, cmd);
                return;
            }

            if (cmd == "KD")
            {
                ushort vk = ushort.Parse(parts[1]);
                heldKeys.Add(vk);
                InjectKey(vk, true);
            }
            else if (cmd == "MM") InjectMouseMove(int.Parse(parts[1]), int.Parse(parts[2]));
            else if (cmd == "MB")
            {
                int b = int.Parse(parts[1]);
                heldButtons.Add(b);
                InjectMouseButton(b, true);
            }
            else if (cmd == "MW") InjectMouseWheel(int.Parse(parts[1]));
        }
    }

    static void SafetyLoop()
    {
        bool wasForeground = true;
        while (running)
        {
            Thread.Sleep(250);
            try
            {
                if (inputIdleMs > 0)
                {
                    long last = Interlocked.Read(ref lastInputTick);
                    if (last != 0 && unchecked(Environment.TickCount - (int)last) > inputIdleMs)
                        ReleaseAllHeld("input_idle");
                }
                if (focusOnly)
                {
                    IntPtr game = FindGameWindow();
                    bool fg = IsGameForeground(game);
                    if (wasForeground && !fg) ReleaseAllHeld("focus_lost");
                    wasForeground = fg;
                }
                FlushDropLog();
            }
            catch { }
        }
    }

    static void LogStat(string json)
    {
        try { Console.Error.WriteLine(json); } catch { }
    }

    static bool IsExtendedKey(ushort vk)
    {
        switch (vk)
        {
            case 0x21: case 0x22: case 0x23: case 0x24: // PgUp, PgDn, End, Home
            case 0x25: case 0x26: case 0x27: case 0x28: // Arrows
            case 0x2D: case 0x2E: // Ins, Del
            case 0xA1: case 0xA3: case 0xA5: // RShift, RCtrl, RAlt
                return true;
            default:
                return false;
        }
    }

    static void InjectKey(ushort vk, bool down)
    {
        ushort scan = (ushort)MapVirtualKey(vk, 0);
        uint flags = (scan != 0 ? KEYEVENTF_SCANCODE : 0u);
        if (IsExtendedKey(vk)) flags |= KEYEVENTF_EXTENDEDKEY;
        if (!down) flags |= KEYEVENTF_KEYUP;

        INPUT[] inputs = new INPUT[1];
        inputs[0].type = INPUT_KEYBOARD;
        inputs[0].u.ki = new KEYBDINPUT
        {
            wVk = vk,
            wScan = scan,
            dwFlags = flags,
            time = 0,
            dwExtraInfo = IntPtr.Zero
        };
        SendInput(1, inputs, Marshal.SizeOf(typeof(INPUT)));
    }

    static void InjectMouseMove(int dx, int dy)
    {
        if (dx == 0 && dy == 0) return;
        INPUT[] inputs = new INPUT[1];
        inputs[0].type = INPUT_MOUSE;
        inputs[0].u.mi = new MOUSEINPUT
        {
            dx = dx,
            dy = dy,
            mouseData = 0,
            dwFlags = MOUSEEVENTF_MOVE,
            time = 0,
            dwExtraInfo = IntPtr.Zero
        };
        SendInput(1, inputs, Marshal.SizeOf(typeof(INPUT)));
    }

    static void InjectMouseButton(int btn, bool down)
    {
        uint flag = 0;
        if (btn == 0) flag = down ? MOUSEEVENTF_LEFTDOWN : MOUSEEVENTF_LEFTUP;
        else if (btn == 1) flag = down ? MOUSEEVENTF_RIGHTDOWN : MOUSEEVENTF_RIGHTUP;
        else if (btn == 2) flag = down ? MOUSEEVENTF_MIDDLEDOWN : MOUSEEVENTF_MIDDLEUP;
        if (flag == 0) return;

        INPUT[] inputs = new INPUT[1];
        inputs[0].type = INPUT_MOUSE;
        inputs[0].u.mi = new MOUSEINPUT
        {
            dwFlags = flag,
            time = 0,
            dwExtraInfo = IntPtr.Zero
        };
        SendInput(1, inputs, Marshal.SizeOf(typeof(INPUT)));
    }

    static void InjectMouseWheel(int delta)
    {
        INPUT[] inputs = new INPUT[1];
        inputs[0].type = INPUT_MOUSE;
        inputs[0].u.mi = new MOUSEINPUT
        {
            mouseData = unchecked((uint)delta),
            dwFlags = MOUSEEVENTF_WHEEL,
            time = 0,
            dwExtraInfo = IntPtr.Zero
        };
        SendInput(1, inputs, Marshal.SizeOf(typeof(INPUT)));
    }

    static IntPtr FindGameWindow()
    {
        if (cachedHwnd != IntPtr.Zero && IsWindow(cachedHwnd) && IsWindowVisible(cachedHwnd))
        {
            RECT rc;
            if (GetClientRect(cachedHwnd, out rc) && (rc.Right - rc.Left) >= 200 && (rc.Bottom - rc.Top) >= 120)
            {
                if (targetPid == 0) return cachedHwnd;
                uint pid;
                GetWindowThreadProcessId(cachedHwnd, out pid);
                if (pid == (uint)targetPid) return cachedHwnd;
            }
        }

        IntPtr found = IntPtr.Zero;
        int bestArea = 0;
        uint wantPid = (uint)Math.Max(0, targetPid);

        EnumWindows((hWnd, lParam) =>
        {
            if (!IsWindowVisible(hWnd) || IsIconic(hWnd)) return true;
            RECT rc;
            if (!GetClientRect(hWnd, out rc)) return true;
            int w = rc.Right - rc.Left;
            int h = rc.Bottom - rc.Top;
            if (w < 200 || h < 120) return true;

            uint pid;
            GetWindowThreadProcessId(hWnd, out pid);

            if (wantPid != 0 && pid == wantPid)
            {
                int area = w * h;
                if (area > bestArea)
                {
                    bestArea = area;
                    found = hWnd;
                }
                return true;
            }

            if (wantPid == 0)
            {
                int len = GetWindowTextLength(hWnd);
                if (len > 0)
                {
                    StringBuilder sb = new StringBuilder(len + 1);
                    GetWindowText(hWnd, sb, sb.Capacity);
                    string title = sb.ToString();
                    bool match = title.IndexOf("Grand Theft Auto VI", StringComparison.OrdinalIgnoreCase) >= 0
                        || title.IndexOf("Americas", StringComparison.OrdinalIgnoreCase) >= 0
                        || title.IndexOf("pxty64fix", StringComparison.OrdinalIgnoreCase) >= 0;
                    if (match && title.IndexOf("Launcher", StringComparison.OrdinalIgnoreCase) < 0
                        && title.IndexOf("Chrome", StringComparison.OrdinalIgnoreCase) < 0
                        && title.IndexOf("Edge", StringComparison.OrdinalIgnoreCase) < 0)
                    {
                        int area = w * h;
                        if (area > bestArea)
                        {
                            bestArea = area;
                            found = hWnd;
                        }
                    }
                }
            }
            return true;
        }, IntPtr.Zero);

        cachedHwnd = found;
        return found;
    }

    static ImageCodecInfo GetJpegEncoder()
    {
        foreach (ImageCodecInfo codec in ImageCodecInfo.GetImageEncoders())
        {
            if (codec.MimeType == "image/jpeg") return codec;
        }
        return null;
    }

    static void InputLoop()
    {
        try
        {
            string line;
            while (running && (line = Console.ReadLine()) != null)
            {
                line = line.Trim();
                if (line.Length == 0) continue;
                string[] parts = line.Split(' ');
                string cmd = parts[0];
                try
                {
                    if (((cmd == "KD" || cmd == "KU" || cmd == "MW") && parts.Length >= 2)
                        || ((cmd == "MM" || cmd == "MB") && parts.Length >= 3))
                        HandleInputCommand(cmd, parts);
                    else if (cmd == "CLIENTS" && parts.Length >= 2)
                    {
                        int n = int.Parse(parts[1]);
                        clientCount = n;
                        if (n == 0) ReleaseAllHeld("no_client");
                    }
                    else if (cmd == "CFG" && parts.Length >= 6)
                    {
                        targetFps = Math.Max(5, Math.Min(60, int.Parse(parts[1])));
                        jpegQuality = Math.Max(25, Math.Min(95, int.Parse(parts[2])));
                        maxWidth = Math.Max(320, Math.Min(1920, int.Parse(parts[3])));
                        maxHeight = Math.Max(180, Math.Min(1080, int.Parse(parts[4])));
                        int newPid = int.Parse(parts[5]);
                        if (newPid != targetPid)
                        {
                            targetPid = newPid;
                            cachedHwnd = IntPtr.Zero;
                        }
                    }
                    else if (cmd == "FOCUS")
                    {
                        IntPtr hw = FindGameWindow();
                        if (hw != IntPtr.Zero)
                        {
                            ShowWindow(hw, 9); // SW_RESTORE
                            SetForegroundWindow(hw);
                        }
                    }
                    else if (cmd == "QUIT")
                    {
                        running = false;
                        break;
                    }
                }
                catch { }
            }
        }
        catch { }
        running = false;
    }

    static void Main(string[] args)
    {
        if (args.Length >= 1) int.TryParse(args[0], out targetPid);
        if (args.Length >= 2) int.TryParse(args[1], out targetFps);
        if (args.Length >= 3) int.TryParse(args[2], out jpegQuality);

        LoadInputSafetyConfig();

        Thread inputThread = new Thread(InputLoop);
        inputThread.IsBackground = true;
        inputThread.Start();

        Thread safetyThread = new Thread(SafetyLoop);
        safetyThread.IsBackground = true;
        safetyThread.Start();

        Stream stdout = Console.OpenStandardOutput();
        ImageCodecInfo jpegCodec = GetJpegEncoder();
        MemoryStream ms = new MemoryStream(256 * 1024);
        byte[] header = new byte[4];

        Bitmap captureBmp = null;
        Bitmap scaledBmp = null;
        int capW = 0, capH = 0, outW = 0, outH = 0;

        Stopwatch sw = Stopwatch.StartNew();
        Stopwatch statSw = Stopwatch.StartNew();
        int framesSent = 0;
        double totalCapMs = 0;

        LogStat("{\"type\":\"ready\"}");

        while (running)
        {
            long frameStart = sw.ElapsedMilliseconds;
            IntPtr hwnd = FindGameWindow();

            if (hwnd == IntPtr.Zero)
            {
                if (statSw.ElapsedMilliseconds >= 1000)
                {
                    LogStat("{\"type\":\"stat\",\"found\":false,\"fps\":0,\"capMs\":0,\"w\":0,\"h\":0}");
                    statSw.Restart();
                }
                Thread.Sleep(150);
                continue;
            }

            RECT rc;
            if (!GetClientRect(hwnd, out rc))
            {
                cachedHwnd = IntPtr.Zero;
                Thread.Sleep(100);
                continue;
            }

            int w = rc.Right - rc.Left;
            int h = rc.Bottom - rc.Top;
            if (w < 64 || h < 64)
            {
                Thread.Sleep(100);
                continue;
            }

            int dstW = w, dstH = h;
            if (dstW > maxWidth || dstH > maxHeight)
            {
                double scale = Math.Min((double)maxWidth / dstW, (double)maxHeight / dstH);
                dstW = Math.Max(160, ((int)(dstW * scale)) & ~1);
                dstH = Math.Max(90, ((int)(dstH * scale)) & ~1);
            }

            try
            {
                if (captureBmp == null || capW != w || capH != h)
                {
                    if (captureBmp != null) captureBmp.Dispose();
                    captureBmp = new Bitmap(w, h, PixelFormat.Format32bppRgb);
                    capW = w; capH = h;
                }

                bool ok = false;
                using (Graphics g = Graphics.FromImage(captureBmp))
                {
                    IntPtr hdc = g.GetHdc();
                    try
                    {
                        ok = PrintWindow(hwnd, hdc, PW_CLIENTONLY | PW_RENDERFULLCONTENT);
                        if (!ok)
                        {
                            POINT pt = new POINT { X = 0, Y = 0 };
                            ClientToScreen(hwnd, ref pt);
                            IntPtr screenDc = GetDC(IntPtr.Zero);
                            if (screenDc != IntPtr.Zero)
                            {
                                ok = BitBlt(hdc, 0, 0, w, h, screenDc, pt.X, pt.Y, SRCCOPY);
                                ReleaseDC(IntPtr.Zero, screenDc);
                            }
                        }
                    }
                    finally
                    {
                        g.ReleaseHdc(hdc);
                    }
                }

                if (ok && jpegCodec != null)
                {
                    Bitmap toEncode = captureBmp;
                    if (dstW != w || dstH != h)
                    {
                        if (scaledBmp == null || outW != dstW || outH != dstH)
                        {
                            if (scaledBmp != null) scaledBmp.Dispose();
                            scaledBmp = new Bitmap(dstW, dstH, PixelFormat.Format24bppRgb);
                            outW = dstW; outH = dstH;
                        }
                        using (Graphics sg = Graphics.FromImage(scaledBmp))
                        {
                            sg.CompositingQuality = CompositingQuality.HighQuality;
                            sg.InterpolationMode = InterpolationMode.HighQualityBicubic;
                            sg.SmoothingMode = SmoothingMode.HighQuality;
                            sg.PixelOffsetMode = PixelOffsetMode.Half;
                            sg.DrawImage(captureBmp, 0, 0, dstW, dstH);
                        }
                        toEncode = scaledBmp;
                    }

                    ms.SetLength(0);
                    using (EncoderParameters ep = new EncoderParameters(1))
                    {
                        ep.Param[0] = new EncoderParameter(System.Drawing.Imaging.Encoder.Quality, (long)jpegQuality);
                        toEncode.Save(ms, jpegCodec, ep);
                    }

                    int len = (int)ms.Length;
                    if (len > 0)
                    {
                        header[0] = (byte)((len >> 24) & 0xFF);
                        header[1] = (byte)((len >> 16) & 0xFF);
                        header[2] = (byte)((len >> 8) & 0xFF);
                        header[3] = (byte)(len & 0xFF);
                        stdout.Write(header, 0, 4);
                        stdout.Write(ms.GetBuffer(), 0, len);
                        stdout.Flush();
                        framesSent++;
                    }
                }
            }
            catch
            {
                cachedHwnd = IntPtr.Zero;
                Thread.Sleep(50);
            }

            long elapsed = sw.ElapsedMilliseconds - frameStart;
            totalCapMs += elapsed;

            if (statSw.ElapsedMilliseconds >= 1000)
            {
                double avgMs = framesSent > 0 ? totalCapMs / framesSent : 0;
                LogStat(string.Format(
                    System.Globalization.CultureInfo.InvariantCulture,
                    "{{\"type\":\"stat\",\"found\":true,\"fps\":{0},\"capMs\":{1:0.0},\"w\":{2},\"h\":{3}}}",
                    framesSent, avgMs, dstW, dstH));
                framesSent = 0;
                totalCapMs = 0;
                statSw.Restart();
            }

            int interval = Math.Max(8, 1000 / Math.Max(1, targetFps));
            int sleep = interval - (int)elapsed;
            if (sleep > 1) Thread.Sleep(sleep);
        }

        if (captureBmp != null) captureBmp.Dispose();
        if (scaledBmp != null) scaledBmp.Dispose();
    }
}
