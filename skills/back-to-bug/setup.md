# Set up Back to Bug or find a missing replay

**Already have an MP4?** Skip the recorder and SSH. Give the investigator the file path on a machine it can access. The [helper](scripts/bb.py) needs Python 3.8+ and both `ffmpeg` and `ffprobe` on the machine decoding the file. Check with `python3 --version`, `ffmpeg -version` and `ffprobe -version`. On a Mac with Homebrew, `brew install python ffmpeg` supplies these tools. Use the user's existing package manager and get permission before installing software.

## Record on a Mac

[Back to Bug](https://github.com/skarpovdev/backtobug) is a separate macOS app. On macOS 14 or newer, download the DMG from the [official releases](https://github.com/skarpovdev/backtobug/releases/latest), drag the app into Applications and open it. The user grants screen recording access in System Settings → Privacy & Security. Reopen the app if prompted.

Check the selected display and start recording. Use a harmless test window, let the buffer fill for a few seconds, then choose **Save replay** from the menu bar or press the default shortcut **⌘⇧B**. Open the saved file to verify the correct screen was captured. Review it for private content before sharing.

The default folder is `~/Movies/Back to Bug`. Use **Open folder** in the app to check the actual location. An empty list can mean the shortcut was changed, the recording was paused, or the clip was saved under another name. Use the MP4 path directly if the helper does not recognize its filename. Installing the app now cannot recover an event it never recorded.

## Optional: run the agent elsewhere

With no configuration, `python3 "$B" list` checks only the local Mac, where `B` is the absolute path to [scripts/bb.py](scripts/bb.py). On other systems supply a local MP4 or configure the recording Macs.

For remote access, use only Macs the user has authorized and already set up for non-interactive SSH. On the agent machine, put one trusted SSH alias per line in `~/.config/back-to-bug/hosts`, for example:

```text
laptop
desktop
```

This list replaces the default. Include `local` to also search the Mac running the agent. Keep aliases in this private file, not in the published skill. The helper sends its Python source over SSH to run on the Mac; no skill installation is needed there. Check the remote shell's tools with `ssh -o BatchMode=yes laptop 'command -v python3 && command -v ffmpeg && command -v ffprobe'` using the actual alias. If SSH is unavailable, ask for a reviewed clip rather than enabling remote access.

Run `python3 "$B" list` again and check for the test replay. An unavailable folder or denied access is a discovery problem, not evidence that the recorder is missing.
