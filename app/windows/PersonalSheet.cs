using System;
using System.IO;
using System.Linq;
using System.Text.RegularExpressions;
using System.Threading;

namespace WarmModern
{
    internal sealed class PersonalLink
    {
        public string member { get; set; }
        public bool meals { get; set; }
        public string sheet { get; set; }
        public string code { get; set; }
        public string editor { get; set; }
    }

    internal sealed partial class GoogleService
    {
        sealed class SheetPermission
        {
            public string id { get; set; }
            public string type { get; set; }
            public string role { get; set; }
            public bool deleted { get; set; }
        }
        sealed class SheetFile
        {
            public string id { get; set; }
            public string mimeType { get; set; }
            public bool trashed { get; set; }
            public bool ownedByMe { get; set; }
            public bool? writersCanShare { get; set; }
            public SheetPermission[] permissions { get; set; }
        }
        sealed class DayValues
        {
            public string spreadsheetId { get; set; }
            public int updatedRows { get; set; }
            public ShoppingRows[] valueRanges { get; set; }
        }
        const string PersonalHeading = "Family Calendar chores 1";

        // Create an empty file in My Drive. There is no invitation API in this
        // app. Only the owner can share the file and choose the other editor.
        PersonalLink CreatePersonal(GoogleCommand command, string token, CancellationToken cancel)
        {
            string code = Guid.NewGuid().ToString("N").Substring(0, 6).ToUpperInvariant();
            var cell = new { userEnteredValue = new { stringValue = PersonalHeading } };
            var content = DriveJson(new {
                properties = new { title = "Family Calendar · My day · " + code },
                sheets = new object[] {
                    new { properties = new { title = "Plan" } },
                    new { properties = new { title = "Checks" },
                        data = new[] { new { rowData = new[] { new { values = new[] { cell } } } } } }
                }
            });
            var created = Decode<DayValues>(Send("POST", SheetApi.TrimEnd('/'), token, content, cancel));
            if (!FileId.IsMatch(created.spreadsheetId ?? "")) throw new InvalidDataException("Check Drive before creating another personal sheet.");
            var file = Decode<SheetFile>(Send("PATCH", DriveApi + "/" + Q(created.spreadsheetId) +
                "?fields=id,writersCanShare", token, DriveJson(new { writersCanShare = false }), cancel));
            if (file.id != created.spreadsheetId || file.writersCanShare != false)
                throw new InvalidDataException("Could not restrict this empty sheet. No plan was shared.");
            return new PersonalLink { member = command.personId, meals = command.meals, sheet = file.id, code = code };
        }

        void VerifyPersonal(GoogleData data, PersonalLink link, string token, CancellationToken cancel)
        {
            var file = Decode<SheetFile>(Send("GET", DriveApi + "/" + Q(link.sheet) +
                "?fields=id,mimeType,trashed,ownedByMe,writersCanShare,permissions(id,role,type,deleted)",
                token, null, cancel));
            if (file.id != link.sheet || file.mimeType != SheetType || file.trashed || !file.ownedByMe)
                throw new InvalidDataException("Reconnect the owner’s original personal sheet.");
            if (file.writersCanShare != false || file.permissions == null ||
                file.permissions.Count(p => p.role == "owner") != 1 ||
                file.permissions.Length > 2 ||
                file.permissions.Any(p => p.type != "user" || p.deleted || !FileId.IsMatch(p.id ?? "") ||
                    (p.role != "owner" && p.role != "writer")))
                throw new InvalidDataException("Keep the personal sheet restricted to the owner and at most one named editor. Turn off sharing by editors in Drive.");
            var editor = file.permissions.FirstOrDefault(p => p.role == "writer");
            if (link.editor != null && (editor == null || editor.id != link.editor))
                throw new InvalidDataException("The editor changed. Unlink this personal sheet and create a new one to share with someone else.");
            if (link.editor == null && editor != null)
            {
                link.editor = editor.id;
                Save(data);
            }
        }

        object PersonalRequest(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            var drive = data.drive;
            if (drive == null || drive.key != command.key)
                throw new InvalidDataException("Connect the owner’s Drive first.");
            var link = drive.personal.FirstOrDefault(p => p.sheet == command.file);
            if (command.action == "createPersonal")
            {
                if (!Regex.IsMatch(command.personId ?? "", @"\A[a-zA-Z0-9_-]{1,64}\z") ||
                    drive.personal.Any(p => p.member == command.personId))
                    throw new InvalidDataException("Choose a person without a linked sheet.");
            }
            else if (link == null || !FileId.IsMatch(link.sheet ?? ""))
                throw new InvalidDataException("Check the personal sheet connection.");
            if (command.action == "unlinkPersonal")
            {
                drive.personal.Remove(link);
                Save(data);
                return null;
            }
            if (command.action == "openPersonal")
            {
                OpenBrowser("https://docs.google.com/spreadsheets/d/" + Q(link.sheet) + "/edit");
                return null;
            }

            var previous = drive.refreshToken;
            try
            {
                return Authorized<object>(data, drive, cancel, token => {
                    if (command.action == "createPersonal")
                    {
                        var added = CreatePersonal(command, token, cancel);
                        drive.personal.Add(added);
                        Save(data);
                        return null;
                    }

                    VerifyPersonal(data, link, token, cancel);
                    var table = SheetApi + Q(link.sheet) + "/values";
                    if (command.action == "personalRead")
                    {
                        var result = Decode<DayValues>(Send("GET", table +
                            ":batchGet?ranges=Plan!A1&ranges=Checks!A1:A&valueRenderOption=FORMULA", token, null, cancel));
                        if (result.spreadsheetId != link.sheet || result.valueRanges == null || result.valueRanges.Length != 2)
                            throw new InvalidDataException("Check the tabs in the personal sheet.");
                        var plan = result.valueRanges[0].values;
                        var rows = result.valueRanges[1].values;
                        if (rows == null || rows.Length == 0 || rows.Length > 16000 ||
                            rows.Any(r => r == null || r.Length != 1 || String.IsNullOrEmpty(r[0]) || r[0].Length > 4096) ||
                            rows[0][0] != PersonalHeading)
                            throw new InvalidDataException("Check the original personal sheet history.");
                        return new { plan = plan != null && plan.Length == 1 && plan[0].Length == 1 ? plan[0][0] : "", rows };
                    }

                    if (command.action != "personalPublish" || String.IsNullOrEmpty(command.content) ||
                        command.content.Length > 40000 || command.content[0] != '{')
                        throw new InvalidDataException("Invalid personal week.");
                    var content = DriveJson(new { values = new[] { new[] { command.content } } });
                    var saved = Decode<DayValues>(Send("PUT", table + "/Plan!A1?valueInputOption=RAW", token, content, cancel));
                    if (saved.spreadsheetId != link.sheet || saved.updatedRows != 1)
                        throw new InvalidDataException("Google has not confirmed the personal week.");
                    return null;
                });
            }
            finally { if (previous != drive.refreshToken) Save(data); }
        }
    }
}
