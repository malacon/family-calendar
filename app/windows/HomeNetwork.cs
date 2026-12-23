using System;
using System.Collections.Generic;
using System.IO;
using System.Linq;
using System.Management;
using System.Net;
using System.Net.NetworkInformation;
using System.Net.Sockets;
using System.Web.Script.Serialization;

namespace WarmModern
{
    // An address such as 192.168.1.20 can also belong to a completely different
    // Wi-Fi network. Bind the user's choice to the Windows network profile too.
    internal sealed class HomeNetwork
    {
        public string key { get; set; }
        public string label { get; set; }
        public string ip { get; set; }
        public string mask { get; set; }

        static bool Private(IPAddress address)
        {
            if (address == null || address.AddressFamily != AddressFamily.InterNetwork) return false;
            var bytes = address.GetAddressBytes();
            return bytes[0] == 10 || bytes[0] == 172 && bytes[1] >= 16 && bytes[1] <= 31 ||
                bytes[0] == 192 && bytes[1] == 168;
        }

        public static bool LocalTest(string root)
        {
#if TEST_BUILD
            return !File.Exists(Path.Combine(root, "home-network.json"));
#else
            return false;
#endif
        }

        public static HomeNetwork Require(string root, string key)
        {
            var match = Available(root).FirstOrDefault(n => n.key == key);
            if (match == null)
                throw new InvalidOperationException("The home network changed. Check the connection and try again.");
            return match;
        }

        public static HomeNetwork[] Available(string root)
        {
#if TEST_BUILD
            if (LocalTest(root)) return new HomeNetwork[0];
            var sample = new JavaScriptSerializer().Deserialize<Dictionary<string,string>>(
                File.ReadAllText(Path.Combine(root, "home-network.json")));
            if (sample["profile"] != "private") return new HomeNetwork[0];
            string profile, ip;
            if (!sample.TryGetValue("network", out profile)) profile = "home";
            if (!sample.TryGetValue("ip", out ip)) ip = "192.168.50.20";
            var wifi = new HomeNetwork { key = profile + ":" + ip, label = "Wi-Fi", ip = ip, mask = "255.255.255.0" };
            string adapters;
            if (!sample.TryGetValue("adapters", out adapters) || adapters != "two") return new[] { wifi };
            return new[] { wifi, new HomeNetwork { key = "wired", label = "Ethernet", ip = "10.1.1.42", mask = "255.255.255.0" } };
#else
            return Detect();
#endif
        }

        // Use one interface on a Windows Private network. Domain, public,
        // unidentified, cellular, tunnel and disconnected links are ineligible.
        static HomeNetwork[] Detect()
        {
            var found = new List<HomeNetwork>();
            var profiles = new Dictionary<int, string>();
            using (var search = new ManagementObjectSearcher(@"root\StandardCimv2",
                "SELECT InterfaceIndex, InstanceID, NetworkCategory FROM MSFT_NetConnectionProfile"))
            using (var rows = search.Get())
            {
                foreach (ManagementObject row in rows)
                using (row)
                {
                    Guid id;
                    int index = Convert.ToInt32(row["InterfaceIndex"]);
                    if (index <= 0) continue;
                    if (profiles.ContainsKey(index) || Convert.ToInt32(row["NetworkCategory"]) != 1 ||
                        !Guid.TryParse(row["InstanceID"] as string, out id) || id == Guid.Empty)
                        profiles[index] = null;
                    else profiles[index] = id.ToString("N");
                }
            }
            foreach (var nic in NetworkInterface.GetAllNetworkInterfaces())
            {
                if (nic.OperationalStatus != OperationalStatus.Up ||
                    (nic.NetworkInterfaceType != NetworkInterfaceType.Wireless80211 &&
                    nic.NetworkInterfaceType != NetworkInterfaceType.Ethernet &&
                    nic.NetworkInterfaceType != NetworkInterfaceType.GigabitEthernet) ||
                    !nic.Supports(NetworkInterfaceComponent.IPv4)) continue;
                var props = nic.GetIPProperties();
                string id;
                if (!profiles.TryGetValue(props.GetIPv4Properties().Index, out id) || id == null ||
                    !props.GatewayAddresses.Any(g => Private(g.Address))) continue;
                foreach (var entry in props.UnicastAddresses)
                {
                    if (!Private(entry.Address) || entry.IPv4Mask == null ||
                        entry.DuplicateAddressDetectionState != DuplicateAddressDetectionState.Preferred) continue;
                    found.Add(new HomeNetwork {
                        key = id + ":" + nic.Id + ":" + entry.Address + ":" + entry.IPv4Mask,
                        label = nic.Name, ip = entry.Address.ToString(), mask = entry.IPv4Mask.ToString()
                    });
                }
            }
            return found.ToArray();
        }
    }
}
