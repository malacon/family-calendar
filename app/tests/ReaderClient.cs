using System;
using System.IO;
using System.Text;

// A stand-in for the two external client programs in a temporary Windows profile.
class ReaderClient
{
    static int Main(string[] args)
    {
        Console.OutputEncoding = new UTF8Encoding(false);
        string client = Path.GetFileNameWithoutExtension(Environment.GetCommandLineArgs()[0]);
        string stem = Path.Combine(AppDomain.CurrentDomain.BaseDirectory, client + "-");
        string command = String.Join(" ", args);
        if (command == "login" || command == "auth login --claudeai")
        {
            File.Copy(stem + "signed-in", stem + "status", true);
            return 0;
        }
        if (command == "login status" || command.EndsWith("auth status --json"))
        {
            var output = client == "codex" ? Console.Error : Console.Out;
            output.WriteLine(File.ReadAllText(stem + "status"));
            return 0;
        }
        if (args[0] == "--print")
        {
            File.WriteAllText(stem + "request", Console.In.ReadToEnd());
            int index = Array.IndexOf(args, "--tools");
            if (index < 0 || args[index+1] != "" || !command.Contains("--no-session-persistence") ||
                !command.Contains("--strict-mcp-config") || !command.Contains("--input-format stream-json") ||
                !command.Contains("--output-format stream-json")) return 2;
            Console.WriteLine(File.ReadAllText(stem + "reply"));
            return 0;
        }
        if (args[0] == "exec")
        {
            File.WriteAllText(stem + "request", Console.In.ReadToEnd());
            int index = Array.IndexOf(args, "--image");
            if (index < 0 || !command.Contains("--ephemeral") || !command.Contains("--sandbox read-only") ||
                !command.Contains("--ignore-user-config") || !command.Contains("--json")) return 2;
            using (var page = new FileStream(args[index+1], FileMode.Open, FileAccess.Read, FileShare.ReadWrite | FileShare.Delete))
            using (var copy = File.Create(stem + "page")) page.CopyTo(copy);
            string reply = File.ReadAllText(stem + "reply");
            if (reply == "WAIT")
            {
                File.WriteAllText(stem + "working", Environment.CurrentDirectory);
                System.Threading.Thread.Sleep(180000);
            }
            Console.WriteLine(reply);
            return 0;
        }
        return 1;
    }
}
