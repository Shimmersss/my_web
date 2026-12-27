// Test host only, compiled after the archive is sealed. Exercise the actual
// Shimmer.exe entry point and WinForms message loop on the Windows runner.
using System;
using System.Diagnostics;
using System.Drawing;
using System.Drawing.Imaging;
using System.IO;
using System.Linq;
using System.Net;
using System.Reflection;
using System.Runtime.InteropServices;
using System.Windows.Forms;

internal static class LauncherCheck
{
    private static readonly string root = AppDomain.CurrentDomain.BaseDirectory;
    private static readonly string binary = Path.Combine(root, "Shimmer.exe");
    private static readonly string profile = Environment.GetEnvironmentVariable("SHIMMER_LIBRARY_PROFILE");
    private static readonly string address = "http://127.0.0.1:" + Environment.GetEnvironmentVariable("SHIMMER_PREVIEW_PORT") + "/";
    private static readonly Timer timer = new Timer { Interval = 150 };
    private static readonly Stopwatch elapsed = Stopwatch.StartNew();
    private static Process duplicate;
    private static Form launcher;
    private enum Step { Start, Accounts, Dismiss, Reuse, Exit }
    private static Step step;

    [DllImport("user32.dll", CharSet = CharSet.Unicode)]
    private static extern IntPtr SendMessage(IntPtr control, uint message, IntPtr wParam, IntPtr lParam);

    private static void Require(bool condition, string error)
    {
        if (!condition) throw new InvalidOperationException(error);
    }

    private static void Served()
    {
        var request = WebRequest.Create(address);
        request.Proxy = null;
        request.Method = "HEAD";
        request.Timeout = 5000;
        using (var result = request.GetResponse())
            Require(result.Headers["X-Shimmer-Profile"] == profile && result.Headers["X-Shimmer-Preview"] == "local",
                "Unexpected profile");
    }

    private static Button Button(string name)
    {
        return launcher.Controls.OfType<Button>().Single(b => b.AccessibleName == name);
    }

    private static void Inspect()
    {
        Require(elapsed.Elapsed.TotalSeconds < 150, "Timed out");
        if (step == Step.Start)
        {
            if (Application.OpenForms.Count == 0) return;
            launcher = Application.OpenForms[0];
            Require(launcher.GetType().Name == "Launcher" && Button("退出小站").Text != "关闭", "Startup failed");
            if (!Button("查看账号").Enabled) return;
            Served();
            foreach (string name in new [] { "月下收藏库", "月下抽卡", "月下占卜", "放映馆", "打开首页", "查看账号", "资料目录", "退出小站" })
            {
                var control = Button(name);
                Require(control.Visible && control.Enabled && launcher.ClientRectangle.Contains(control.Bounds),
                    "Missing or clipped launcher control");
            }
            // Never take a picture while the credential window is open.
            Require(Application.OpenForms.Count == 1, "Unexpected dialog");
            using (var image = new Bitmap(launcher.Width, launcher.Height))
            {
                launcher.DrawToBitmap(image, new Rectangle(Point.Empty, launcher.Size));
                image.Save(Path.Combine(Environment.GetEnvironmentVariable("RUNNER_TEMP"), "Shimmer-Window.png"), ImageFormat.Png);
            }
            Console.WriteLine("PASS packaged launcher is serving the isolated library");
            step = Step.Accounts;
            launcher.BeginInvoke((Action)Button("查看账号").PerformClick);
        }
        else if (step == Step.Accounts)
        {
            var dialog = Application.OpenForms.Cast<Form>().SingleOrDefault(f => f.Text == "本机账号");
            if (dialog == null || !dialog.Visible) return;
            foreach (string role in new [] { "普通用户口令", "管理员口令" })
            {
                var field = dialog.Controls.OfType<TextBox>().Single(t => t.AccessibleName == role);
                Require(field.Visible && field.ReadOnly && field.UseSystemPasswordChar && field.TextLength == 32 &&
                    dialog.ClientRectangle.Contains(field.Bounds), "Missing, clipped or unmasked account field");
                // EM_GETPASSWORDCHAR returns the native masking character without reading any credentials.
                Require(SendMessage(field.Handle, 0x00D2, IntPtr.Zero, IntPtr.Zero) != IntPtr.Zero, "No native password mask");
            }
            Console.WriteLine("PASS both native password fields are masked and read-only");
            step = Step.Dismiss;
            dialog.Close();
        }
        else if (step == Step.Dismiss && launcher.Enabled && Application.OpenForms.Count == 1)
        {
            duplicate = Process.Start(new ProcessStartInfo(binary, "--no-open") { UseShellExecute = false, WorkingDirectory = root });
            step = Step.Reuse;
        }
        else if (step == Step.Reuse && duplicate.HasExited)
        {
            Require(duplicate.ExitCode == 0 && launcher.Visible, "Duplicate launcher did not exit normally");
            Served();
            duplicate.Dispose();
            step = Step.Exit;
            Button("退出小站").PerformClick();
        }
    }

    [STAThread]
    private static int Main()
    {
        Require(profile != null && profile.StartsWith("cinema-test-"), "Test profile required");
        timer.Tick += delegate {
            try { Inspect(); }
            catch (Exception failure)
            {
                Console.Error.WriteLine("Launcher check failed at " + step + ": " + failure.GetType().Name);
                Environment.Exit(1);
            }
        };
        Application.Idle += delegate { if (!timer.Enabled) timer.Start(); };
        Assembly.LoadFrom(binary).EntryPoint.Invoke(null, new object[] { new string[] { "--no-open" } });
        timer.Dispose();
        Require(step == Step.Exit && elapsed.Elapsed.TotalSeconds < 150, "Launcher exited unexpectedly");
        return 0;
    }
}
