# Offline tools and optional online cookbook reading

The calendar works without these downloads. Try **Read printed text** for a clear printed cookbook page first. It is built in and runs on the device. For handwriting, meal suggestions or voice, choose one of the optional Windows packs below. For a page you want to share with an online reader, you can also [use a ChatGPT or Claude subscription](#read-a-page-with-chatgpt-or-claude).

## Get a pack on Windows

1. Extract the Windows ZIP. Close the calendar before installing or changing a pack. Check that the computer is plugged in and has enough free space for the download and extracted files.
2. From the extracted **Family Calendar** folder, open Windows PowerShell and run `.\setup-offline.ps1`. Choose **1** for English voice (about 160 MB), **2** for Recipes (about 1.6 GB), or **3** for both. Only run scripts from a source you trust. If Windows blocks scripts, check the file’s source and your device policy. You can still use touch controls and the built-in printed reader.
3. Wait for verification, then start Family Calendar. The packs are separate from the app and your backups. They live under `%LOCALAPPDATA%\Family Calendar\Offline tools` for this Windows user. To remove both, turn voice off, exit the calendar and remove only the **Offline tools** folder. Leave the rest of the calendar folder in place.

Setup downloads pinned Windows engines from GitHub and model files from Hugging Face. It checks file hashes and stops if they differ. Downloading these files reveals ordinary download information to those sites. Reading recipes and hearing commands require no account or online inference. There’s no automatic download when the app starts.

### Reuse verified downloads

If you already have the packs for this version on another Windows PC, copy only its **Offline tools** folder to a trusted drive. Leave the **Downloads** subfolder and the model subfolders in place. From the new app folder run `.\setup-offline.ps1 -Source 'D:\Offline tools'` with the path to that copy. Setup checks the archives and models, then extracts the engines locally. A missing or altered file stops local setup. It will not switch to an online download.

If you already tested both packs from source on this computer, close the app and run `.\scripts\setup-offline.ps1 -Source .\.cache\offline-tools` in the project’s `app` folder. This installs only the pack you choose for the current Windows account.

## Read a cookbook page or handwritten card

- **On the display**, open **Meals → Cookbooks → Choose scan or photo**. Select a page.
- **On a paired phone**, allow recipe and album photos for this device. Choose **Photos → Take a photo** or **Choose cookbook pages**. Use even lighting, show one page at a time and keep all the measurements in frame. For a two-sided card take both sides in order. Keep the Companion open and the PC awake for transfer and local AI.
- **Keep the original** in your photo library or choose **Save original on this device** before leaving the phone form. The household receives a cleaned copy. It can be resized to fit. Use the original for archiving handwriting, dates and family history. The saved page is available from the recipe and in household backups. It stays out of the slideshow and shared shopping sheets.

Choose **Read printed text** for print, or **Read with local AI** for print or handwriting. Local AI runs on Windows and can take a minute or more on an older PC. Cancel if needed. A page can still be saved or entered manually if the pack is missing.

**Check every amount and direction against the picture.** A reader can turn teaspoons into tablespoons, lose a fraction, or supply words that are absent. We saw a spoon-size error on a real handwritten sample. Tap a highlighted line to jump to a spoon measure, an unusual quantity or an unclear passage marked `[?]`. Compare yield, fractions, units, time, temperature and method before marking the review box. Editing the text resets the check. Choose **Use corrected text**, review the recipe fields and then save. A draft never places a grocery order or changes a meal by itself.

## Read a page with ChatGPT or Claude

Online reading starts **off**. It works in your household on the Windows display and on paired phones that can add recipe photos. You need internet access and an eligible subscription signed in on the PC. You can skip the offline Recipes pack. Every reading counts toward that one subscription, so check its limits and extra usage settings first. If other people will use it, check your provider’s terms on sharing an account.

1. Open **Settings → Connections → Cookbook reader**. You can also choose **Set up online reading** beside a page in the recipe editor. If this display has an administrator PIN, enter it for setup and each online reading at the display.
2. Choose **ChatGPT by OpenAI** or **Claude by Anthropic**. Family Calendar checks the official Windows client. If needed, open the guide and use the native Windows installer for [Codex CLI](https://developers.openai.com/codex/cli/) or [Claude Code](https://code.claude.com/docs/en/setup). Choose **Check again**.
3. If prompted, open the client’s sign-in and finish in your browser. You can also run `codex login` or `claude auth login --claudeai` in Windows PowerShell. Use the [ChatGPT sign-in](https://developers.openai.com/codex/auth/) or [Claude subscription](https://support.claude.com/en/articles/15036540-use-the-claude-agent-sdk-with-your-claude-plan). Changing sign-in affects that client elsewhere on this PC. Choose **Check again → Save reader**. You don’t need to enter an API key.
4. Go to **Meals → Cookbooks → Choose scan or photo**. For a saved page, including one from a paired phone, open its recipe and choose **Edit**. Select the page and tap **Read with ChatGPT** or **Read with Claude**. Enlarge the preview if needed. Check the whole image for private details before choosing **Send to OpenAI** or **Send to Anthropic**. Cancel here to share nothing. On a paired phone, choose the page under **Photos → Cookbooks** and use the same buttons there.
5. Compare the draft with the photo. Correct the text, check the review box and choose **Use corrected text**. Review each additional page separately. After the first page, the reader appends ingredients and directions. Choose **Save recipe** to keep your changes.

**If reading stops**, check the connection, client updates, sign-in and usage limits. Cancel the reading to return to your draft. You can still read print, use the local model or type by hand. To change providers without closing the draft, tap **Reader settings**. To disable online reading, choose **Off → Save reader**. This leaves the client signed in. [Privacy](PRIVACY.md#recipe-and-voice-privacy) explains what is shared.

## Pick a meal

While adding a dish in **Meals**, choose **Suggest a recipe**. The shortlist comes from your own Cookbooks. You can pick directly or describe what you want and choose **Find with local AI**. The app asks the local model to choose among saved candidates. Review the recipe, planned portions and any leftovers before saving the meal. A suggestion does not check pantry stock or dietary restrictions.

## Try voice in Demo

1. Choose **Settings → Display → Voice commands → Enable voice commands**. Select **Read replies aloud** if you want replies through the speakers. Save. Demo and your household have separate settings.
2. Tap **Speak**, wait until the display is listening and say one short command. The microphone listens for at most eight seconds per command. Try “Show tomorrow”, “Show this week”, “What’s for dinner tonight?” or “What chores are left today?”.
3. Try “Add milk to Groceries” or “Mark feed the fish complete” for a matching chore. Check what the display heard before choosing **Confirm** or **Cancel**. Use **Answer by voice** if needed. Say “Yes, confirm” or “Cancel”. With no clear confirmation within the time limit, the proposal expires.
4. Tap **Stop** to interrupt listening. **Turn voice off** ends the session and disables voice. Settings can also disable it.

**Hands free** is experimental. Enable **Listen for “Hey Calendar” until I close the app** with an installed offline Windows English speech recognizer. Say “Hey Calendar”, pause for the listening indicator, then give the command. Tap the wake control to stop waiting. Switching calendars or closing the app ends wake listening. Opening an editor, changing apps or starting the idle slideshow pauses it.

Voice uses the Windows microphone and an installed local voice. Check the default input device, Windows microphone access for desktop apps and the installed English speech components if needed. Touch remains available. Audio and raw transcripts stay out of history and backups. Confirmed grocery and chore changes follow the same sharing rules as touch edits.

The optional engines are [whisper.cpp](https://github.com/ggml-org/whisper.cpp) with [base.en](https://huggingface.co/ggerganov/whisper.cpp), and [llama.cpp](https://github.com/ggml-org/llama.cpp) with [Qwen3-VL 2B](https://huggingface.co/Qwen/Qwen3-VL-2B-Instruct-GGUF). The recipe engine runs briefly on a password-protected loopback address on this PC. It accepts no remote household connections. For more on copies, sharing and removal, see [Privacy](PRIVACY.md).
