using System;
using System.IO;
using System.Linq;
using System.Threading;

namespace WarmModern
{
    internal sealed partial class GoogleService
    {
        const string SheetType = "application/vnd.google-apps.spreadsheet";
        const string SheetApi = "https://sheets.googleapis.com/v4/spreadsheets/";

        sealed class ShoppingRows { public string[][] values { get; set; } }
        sealed class Appended { public string spreadsheetId { get; set; } public Counts updates { get; set; } }
        sealed class Counts { public int updatedRows { get; set; } }

        string OwnedRange(string sheet, string token, CancellationToken cancel)
        {
            if (!FileId.IsMatch(sheet ?? "")) throw new InvalidDataException("Check the shopping sheet link.");
            var meta = Decode<SheetFile>(Send("GET", DriveApi + "/" + Q(sheet) +
                "?fields=id,mimeType,trashed,ownedByMe,permissions(id,type,role,deleted)", token, null, cancel));
            if (meta.id != sheet || meta.mimeType != SheetType || meta.trashed || !meta.ownedByMe)
                throw new InvalidDataException("Use a shopping sheet in the Drive folder owner's account.");
            if (meta.permissions == null || meta.permissions.Count(p => p != null && p.role == "owner") != 1 ||
                meta.permissions.Any(p => p == null || p.type != "user" || p.deleted || !FileId.IsMatch(p.id ?? "")))
                throw new InvalidDataException("Set Drive access to Restricted and share the shopping sheet only with named people.");
            return SheetApi + Q(sheet) + "/values/Groceries!A1:A";
        }

        string[][] ReadShoppingRows(string range, string token, CancellationToken cancel)
        {
            var values = Decode<ShoppingRows>(Send("GET", range + "?valueRenderOption=FORMULA", token, null, cancel)).values;
            if (values == null || values.Length == 0 || values.Length > 40000 ||
                values.Any(r => r == null || r.Length != 1 || String.IsNullOrEmpty(r[0]) || r[0].Length > 4096) ||
                values[0][0] != "Family Calendar groceries 1")
                throw new InvalidDataException("Choose a Family Calendar shopping sheet with its original header.");
            return values;
        }

        object ShoppingRequest(GoogleData data, GoogleCommand command, CancellationToken cancel)
        {
            var drive = data.drive;
            if (drive == null || drive.key != command.key)
                throw new InvalidDataException("Connect the owner's Drive folder first.");
            if (command.action == "unlinkShopping")
            {
                drive.shoppingSheet = null;
                Save(data);
                return null;
            }
            var sheet = command.file;
            bool attach = command.action == "linkShopping";
            if (!FileId.IsMatch(sheet ?? "") || (attach ? drive.shoppingSheet != null : drive.shoppingSheet != sheet))
                throw new InvalidDataException("Check the linked shopping sheet and try again.");

            var previous = drive.refreshToken;
            try
            {
                return Authorized<object>(data, drive, cancel, token => {
                    string range = OwnedRange(sheet, token, cancel);
                    if (command.action == "shoppingAppend")
                    {
                        var rows = json.Deserialize<string[][]>(command.content);
                        if (rows == null || rows.Length == 0 || rows.Length > 256 ||
                            rows.Any(r => r == null || r.Length != 1 || String.IsNullOrEmpty(r[0]) ||
                                  r[0].Length > 4096 || r[0][0] != '{'))
                            throw new InvalidDataException("Invalid shopping changes.");
                        var reply = Decode<Appended>(Send("POST", range + ":append?valueInputOption=RAW&insertDataOption=INSERT_ROWS",
                            token, DriveJson(new { values = rows }), cancel));
                        if (reply.spreadsheetId != sheet || reply.updates == null || reply.updates.updatedRows != rows.Length)
                            throw new InvalidDataException("Google has not confirmed those shopping changes.");
                        return null;
                    }
                    var values = ReadShoppingRows(range, token, cancel);
                    if (attach)
                    {
                        drive.shoppingSheet = sheet;
                        Save(data);
                    }
                    return values;
                });
            }
            catch (GoogleFailure ex)
            {
                if (ex.Status == 404)
                    throw new InvalidDataException("Open this sheet in the owner's shopping app first. Use the same Google project as Windows.");
                throw;
            }
            finally { if (previous != drive.refreshToken) Save(data); }
        }
    }
}
