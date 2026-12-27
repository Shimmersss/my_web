// Desktop shell for the loopback-only preview. Built with the inbox .NET Framework compiler.
using System;
using System.Collections.Generic;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Drawing2D;
using System.IO;
using System.Reflection;
using System.Text;
using System.Text.RegularExpressions;
using System.Threading;
using System.Web.Script.Serialization;
using System.Windows.Forms;

[assembly: AssemblyTitle("闪闪小站")]
[assembly: AssemblyProduct("Shimmer Web · 本地预览")]

internal sealed class Coast : Panel
{
    internal Coast()
    {
        DoubleBuffered = true;
        AccessibleName = "闪闪小站";
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        Graphics g = e.Graphics;
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
        g.ScaleTransform(Width / 648f, Height / 164f);
        Rectangle sky = new Rectangle(0, 0, 648, 164);
        using (var bg = new LinearGradientBrush(sky, Color.FromArgb(13, 31, 52), Color.FromArgb(33, 86, 99), 14f))
            g.FillRectangle(bg, sky);
        using (var orbit = new Pen(Color.FromArgb(75, 183, 220, 214)))
        using (var stars = new SolidBrush(Color.FromArgb(236, 228, 199)))
        using (var glow = new SolidBrush(Color.FromArgb(18, 246, 216, 153)))
        using (var moon = new LinearGradientBrush(new Point(522, 39), new Point(538, 96),
            Color.FromArgb(255, 249, 213), Color.FromArgb(237, 179, 113)))
        {
            g.DrawEllipse(orbit, 465, 1, 130, 130);
            g.DrawEllipse(orbit, 435, -29, 190, 190);
            var rng = new Random(15);
            for (int i = 0; i < 46; i++)
            {
                int x = rng.Next(292, 645), y = rng.Next(5, 113);
                float size = i % 7 == 0 ? 2.6f : 1.2f;
                g.FillEllipse(stars, x, y, size, size);
            }
            for (int r = 90; r > 33; r -= 7) g.FillEllipse(glow, 530 - r, 66 - r, 2*r, 2*r);
            g.FillEllipse(moon, 500, 36, 60, 60);
            g.DrawLine(orbit, 300, 111, 648, 111);
            for (int i = 0; i < 20; i++)
            {
                int x = rng.Next(480 - i, 534 + i);
                g.DrawLine(orbit, x, 113 + i*3, rng.Next(535, 586), 113 + i*3);
            }
        }
        using (var headland = new SolidBrush(Color.FromArgb(14, 44, 62)))
        {
            g.FillPolygon(headland, new [] { new Point(648, 81), new Point(615, 95),
                new Point(603, 94), new Point(564, 111), new Point(648, 111) });
            g.FillPolygon(headland, new [] { new Point(268, 164), new Point(336, 124),
                new Point(393, 137), new Point(424, 133), new Point(506, 164) });
        }
        using (var title = new Font("Microsoft YaHei UI", 31, FontStyle.Bold, GraphicsUnit.Pixel))
        using (var small = new Font("Segoe UI", 11, FontStyle.Bold, GraphicsUnit.Pixel))
        using (var subtitle = new Font("Microsoft YaHei UI", 13, GraphicsUnit.Pixel))
        using (var mint = new SolidBrush(Color.FromArgb(179, 218, 212)))
        {
            g.DrawString("S H I M M E R     /     L O C A L", small, mint, 33, 28);
            g.DrawString("闪闪小站", title, Brushes.White, 29, 52);
            g.DrawString("本机资料库   ·   关闭窗口后停止服务", subtitle, mint, 32, 110);
        }
    }
}

// Keep a real accessible Button, including its keyboard and high-contrast behaviour.
internal sealed class Destination : Button
{
    internal string Route;

    private void DrawSymbol(Graphics g, Brush paper, Color accent)
    {
        using (var pen = new Pen(accent, 1.65f))
        using (var brush = new SolidBrush(accent))
        {
            pen.LineJoin = LineJoin.Round;
            pen.StartCap = pen.EndCap = LineCap.Round;
            if (Route == "moonlit-collection")
            {
                g.DrawRectangle(pen, 27, 23, 14, 19);
                g.DrawLines(pen, new [] { new Point(44,26), new Point(44,45), new Point(30,45) });
                g.FillPolygon(brush, new [] { new Point(34,27), new Point(38,33), new Point(34,38), new Point(30,33) });
            }
            else if (Route == "moonlit-draw")
            {
                g.DrawPolygon(pen, new [] { new Point(34,22), new Point(37,30), new Point(45,33),
                    new Point(37,36), new Point(34,44), new Point(31,36), new Point(23,33), new Point(31,30) });
                g.FillEllipse(brush, 41,22,3,3);
            }
            else if (Route == "tarot-reading")
            {
                g.FillEllipse(brush, 24,23,20,20);
                g.FillEllipse(paper, 29,20,18,18);
                g.FillEllipse(brush, 37,26,4,4);
            }
            else
            {
                g.DrawEllipse(pen, 24,23,20,20);
                g.FillPolygon(brush, new [] { new Point(32,28), new Point(39,33), new Point(32,38) });
            }
            g.DrawLines(pen, new [] { new Point(260,29), new Point(264,33), new Point(260,37) });
        }
    }

    protected override void OnPaint(PaintEventArgs e)
    {
        if (SystemInformation.HighContrast) { base.OnPaint(e); return; }
        var g = e.Graphics;
        g.Clear(Parent.BackColor);
        g.SmoothingMode = SmoothingMode.AntiAlias;
        g.TextRenderingHint = System.Drawing.Text.TextRenderingHint.AntiAliasGridFit;
        g.ScaleTransform(Width / 287f, Height / 66f);
        bool hover = Enabled && ClientRectangle.Contains(PointToClient(Cursor.Position));
        bool focus = Focused && ShowFocusCues;
        bool gold = Route == "moonlit-draw" || Route == "media";
        var accent = !Enabled ? Color.Gray : gold ? Color.FromArgb(146,84,37) : Color.FromArgb(26,99,99);
        var edge = focus || hover ? accent : Color.FromArgb(210,219,215);
        using (var outline = new GraphicsPath())
        using (var border = new Pen(edge, focus ? 2.4f : 1.25f))
        using (var fill = new SolidBrush(hover ? Color.FromArgb(244,250,247) : Color.White))
        using (var wash = new SolidBrush(gold ? Color.FromArgb(255,239,214) : Color.FromArgb(222,242,238)))
        using (var title = new Font(Font.FontFamily, 16, FontStyle.Bold, GraphicsUnit.Pixel))
        using (var small = new Font(Font.FontFamily, 12, GraphicsUnit.Pixel))
        using (var primary = new SolidBrush(Enabled ? ForeColor : Color.Gray))
        using (var secondary = new SolidBrush(Color.FromArgb(78,98,104)))
        {
            outline.AddArc(1.5f,1.5f,22,22,180,90);
            outline.AddArc(263.5f,1.5f,22,22,270,90);
            outline.AddArc(263.5f,42.5f,22,22,0,90);
            outline.AddArc(1.5f,42.5f,22,22,90,90);
            outline.CloseFigure();
            g.FillPath(fill,outline);
            g.DrawPath(border,outline);
            g.FillEllipse(wash,14,13,40,40);
            DrawSymbol(g,wash,accent);
            g.DrawString(Text,title,primary,65,11);
            g.DrawString(AccessibleDescription,small,secondary,66,36);
        }
    }
}

internal sealed class Launcher : Form
{
    private readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    private readonly List<Button> shortcuts = new List<Button>();
    private readonly Color ink = Color.FromArgb(22, 50, 62);
    private readonly Color paper = Color.FromArgb(249, 248, 242);
    private readonly Color green = Color.FromArgb(21, 95, 90);
    private readonly Label status = new Label();
    private readonly Button exit;
    private readonly bool autoOpen;
    private Process node;
    private bool closing, done, ready;
    private string address, home;

    private Button ActionButton(string text, int x, int y, int width, int height, EventHandler action,
        string route = null, string detail = null)
    {
        Button button = route == null ? new Button() : new Destination { Route = route };
        button.Text = button.AccessibleName = text;
        button.AccessibleDescription = detail;
        button.Bounds = new Rectangle(x,y,width,height);
        button.FlatStyle = FlatStyle.Flat;
        button.UseVisualStyleBackColor = false;
        button.BackColor = Color.White;
        button.ForeColor = ink;
        button.Cursor = Cursors.Hand;
        button.FlatAppearance.BorderColor = Color.FromArgb(212, 220, 216);
        button.FlatAppearance.MouseOverBackColor = Color.FromArgb(226, 239, 233);
        button.Click += action;
        Controls.Add(button);
        if (route != null) { button.Enabled = false; shortcuts.Add(button); }
        return button;
    }

    private void Route(string title, string detail, string route, int x, int y)
    {
        ActionButton(title, x, y, 287, 66, delegate { Open(address + route); }, route, detail);
    }

    internal Launcher(bool open)
    {
        autoOpen = open;
        Text = "闪闪小站  ·  本地预览";
        Icon = Icon.ExtractAssociatedIcon(Application.ExecutablePath);
        Font = new Font("Microsoft YaHei UI", 10);
        BackColor = paper;
        FormBorderStyle = FormBorderStyle.FixedSingle;
        MaximizeBox = false;
        StartPosition = FormStartPosition.CenterScreen;
        AutoScaleDimensions = new SizeF(96,96);
        AutoScaleMode = AutoScaleMode.Dpi;
        ClientSize = new Size(648, 444);
        Controls.Add(new Coast { Bounds = new Rectangle(0,0,648,164) });
        Route("月下收藏库", "110 款动态牌面", "moonlit-collection", 32, 190);
        Route("月下抽卡", "积分抽取", "moonlit-draw", 329, 190);
        Route("月下占卜", "牌阵与记录", "tarot-reading", 32, 266);
        Route("放映馆", "剧集与播放", "media", 329, 266);
        status.Bounds = new Rectangle(30,345,584,27);
        status.ForeColor = green;
        status.Text = "正在打开本地资料库…";
        Controls.Add(status);
        var start = ActionButton("打开首页", 32, 382, 110, 38, delegate { Open(address); });
        var account = ActionButton("查看账号", 152, 382, 110, 38, delegate { Accounts(); });
        var files = ActionButton("资料目录", 272, 382, 110, 38, delegate { Open(home); });
        start.Enabled = account.Enabled = files.Enabled = false;
        shortcuts.Add(start);
        shortcuts.Add(account);
        shortcuts.Add(files);
        exit = ActionButton("退出小站", 506, 382, 110, 38, delegate { Close(); });
        exit.BackColor = ink;
        exit.ForeColor = Color.White;
        exit.FlatAppearance.MouseOverBackColor = green;
        Shown += delegate { StartPreview(); };
        FormClosing += WhenClosing;
    }

    private void Open(string target)
    {
        try { Process.Start(new ProcessStartInfo(target) { UseShellExecute = true }); }
        catch { MessageBox.Show(this, "请手动打开 " + target, Text); }
    }

    private void Accounts()
    {
        try
        {
            using (var dialog = new Form {
                Text = "本机账号", ClientSize = new Size(466,265), BackColor = paper, Font = Font,
                FormBorderStyle = FormBorderStyle.FixedDialog, MaximizeBox = false, MinimizeBox = false,
                StartPosition = FormStartPosition.CenterParent, ShowInTaskbar = false, AutoScaleMode = AutoScaleMode.Dpi
            })
            {
                var fields = new List<TextBox>();
                var reveal = new CheckBox { Text = "显示口令", Bounds = new Rectangle(24,184,126,32) };
                for (int i = 0; i < 2; i++)
                {
                    string path = Path.Combine(home, i == 0 ? "preview.local" : "preview-admin.local");
                    if (!File.Exists(path) && i == 1) continue;
                    var info = new FileInfo(path);
                    if (info.Length > 4096 || info.Attributes.HasFlag(FileAttributes.ReparsePoint)) throw new IOException();
                    var data = new JavaScriptSerializer().Deserialize<Dictionary<string,string>>(File.ReadAllText(path));
                    if (data["username"] != (i == 0 ? "station" : "root") ||
                        !Regex.IsMatch(data["password"], "^[0-9a-f]{32}$")) throw new IOException();
                    string role = i == 0 ? "普通用户" : "管理员";
                    dialog.Controls.Add(new Label { Text = role + "    " + data["username"], ForeColor = ink,
                        Bounds = new Rectangle(23,21 + 79*i,408,26) });
                    var field = new TextBox {
                        AccessibleName = role + "口令", Text = data["password"], Font = new Font("Consolas", 12),
                        Bounds = new Rectangle(26,49 + 79*i,410,29), ReadOnly = true, UseSystemPasswordChar = true
                    };
                    dialog.Controls.Add(field);
                    fields.Add(field);
                }
                reveal.CheckedChanged += delegate {
                    foreach (var box in fields) box.UseSystemPasswordChar = !reveal.Checked;
                };
                dialog.Controls.Add(reveal);
                dialog.Controls.Add(new Label { Text = "仅用于本机登录。请勿分享账号、口令或资料目录。", ForeColor = green,
                    Bounds = new Rectangle(22,225,430,26) });
                dialog.ShowDialog(this);
            }
        }
        catch { MessageBox.Show(this, "无法读取本机账号。请检查资料目录中的账号文件。", Text); }
    }

    private void UpdateWindow(Action action)
    {
        if (IsDisposed || !IsHandleCreated) return;
        try { BeginInvoke(action); }
        catch (InvalidOperationException) { }
    }

    private void StartPreview()
    {
        try
        {
            string port = Environment.GetEnvironmentVariable("SHIMMER_PREVIEW_PORT") ?? "4175";
            string profile = Environment.GetEnvironmentVariable("SHIMMER_LIBRARY_PROFILE") ?? "cinema-local";
            int number;
            if (!Int32.TryParse(port, out number) || number < 1024 || number > 65535 ||
                !Regex.IsMatch(profile, "^cinema-[a-z0-9-]{1,32}$")) throw new ArgumentException();
            address = "http://127.0.0.1:" + number + "/";
            home = Path.Combine(Environment.GetEnvironmentVariable("LOCALAPPDATA"), "ShimmerWeb", profile);
            var start = new ProcessStartInfo {
                FileName = Path.Combine(root, @"runtime\node\node.exe"),
                Arguments = @"front\scripts\preview-local.mjs --library --with-admin --control-stdin --reuse --no-open",
                WorkingDirectory = root, CreateNoWindow = true, UseShellExecute = false,
                RedirectStandardOutput = true, RedirectStandardInput = true, RedirectStandardError = true,
                StandardOutputEncoding = Encoding.UTF8, StandardErrorEncoding = Encoding.UTF8
            };
            node = new Process { StartInfo = start };
            node.OutputDataReceived += delegate(object sender, DataReceivedEventArgs e) {
                if (e.Data == "[shimmer-ready] " + address || e.Data == "[shimmer-reused] " + address)
                    UpdateWindow(delegate {
                        if (closing) return;
                        ready = true;
                        foreach (var item in shortcuts) item.Enabled = true;
                        shortcuts[0].Focus();
                        status.Text = "●   本机运行中     " + address;
                        if (autoOpen) Open(address + "moonlit-collection");
                    });
            };
            node.Start();
            node.BeginOutputReadLine();
            node.BeginErrorReadLine();
            ThreadPool.QueueUserWorkItem(delegate {
                node.WaitForExit();
                UpdateWindow(delegate {
                    done = true;
                    if (closing || (ready && node.ExitCode == 0)) Close();
                    else Failed();
                });
            });
        }
        catch { Failed(); }
    }

    private void Failed()
    {
        done = true;
        status.ForeColor = Color.FromArgb(167, 55, 47);
        status.Text = "无法运行。请确认解压完整，或用 cinema.cmd 查看启动提示。";
        foreach (var item in shortcuts) item.Enabled = false;
        exit.Text = "关闭";
    }

    private void WhenClosing(object sender, FormClosingEventArgs e)
    {
        if (done || node == null) return;
        e.Cancel = true;
        if (closing) return;
        closing = true;
        status.Text = "正在保存本地资料并退出…";
        foreach (var item in shortcuts) item.Enabled = false;
        exit.Enabled = false;
        try { node.StandardInput.Close(); }
        catch (IOException) { }
    }

    [STAThread]
    internal static void Main(string[] args)
    {
        Application.EnableVisualStyles();
        Application.SetCompatibleTextRenderingDefault(false);
        using (var window = new Launcher(Array.IndexOf(args, "--no-open") < 0)) Application.Run(window);
    }
}
