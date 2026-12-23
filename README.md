<div align="center">

# voiceblacklist

**A [Sunbird](https://github.com/sunbird-tools/sunbird) plugin that mutes, deafens and disconnects the people you pick whenever they join voice.**

![Platform](https://img.shields.io/badge/platform-desktop-111)
![Free to modify](https://img.shields.io/badge/free%20to-modify-2ea44f)

**English** · [العربية](README.ar.md)

</div>

---

## Installation, with automatic updates

1. In Discord, open **Settings → Sunbird** and go to the plugin catalog.
2. Choose **Add Repository** and paste:
   ```
   https://raw.githubusercontent.com/9at00/voiceblacklist/main/external.json
   ```
3. Install **voiceblacklist** from that repository and turn it on.

With Sunbird's auto update on, new versions install when Discord starts. A copy put in the plugins folder by hand does not update.

Requires Sunbird `2026.12.21` or newer.

## Usage

- **Add someone:** right-click them and choose **Add to voice blacklist**. It applies to one server.
- **See the list:** right-click a voice channel and choose **Voice blacklist**. Picking a name removes it.
- **Remove someone:** the mute and deafen the plugin gave are lifted, now or the next time they join.

| Setting | Default | |
|---|---|---|
| Language | العربية | Language of messages and menus |
| Delay | 1 second | Wait before each action, from 0.5 to 2 seconds |
| Server mute | On | Needs Mute Members |
| Server deafen | On | Needs Deafen Members |
| Disconnect | On | Needs Move Members |

## Icons (optional)

The menu rows use the plugin's own icon when the **9at** icon pack is on. In Sunbird's theme settings, under **Icon packs**, import this link:

```
https://raw.githubusercontent.com/9at00/voiceblacklist/main/icon-pack/manifest.json
```

The pack redraws two of Discord's icons, `VoiceX` and `UserArrowDiagonalBottomRight`, wherever Discord uses them. Without it, the rows show Discord's own icons.

## Limits

- Discord's servers enforce permissions, and you cannot act on people ranked above you.
- Requests go out as the account that is open in Discord.
- At most 10 actions every 30 seconds. Server protection bots may still remove your role for fast repeated actions.

## Plugin permissions

| Permission | Why |
|---|---|
| `gateway` | See who joins and leaves voice, and which channels are voice channels |
| `gateway-send` | Notice which server you join voice in. It changes and sends nothing |
| `discord-read` | List your servers when it cannot tell which one you mean |
| `discord-write` | Mute, deafen and disconnect |

Nothing is sent anywhere except Discord.

## Releasing a change

Edit `voiceblacklist.js` and raise `// @version` at the top. Sunbird ignores a change whose version did not go up. An update that asks for new permissions has to be reinstalled by hand.

Tests need only Node.js: `node test/sim.js`

## Disclaimer

Client modifications are against Discord's Terms of Service, and using one can get your account banned. Use it at your own risk, and only in servers where you are allowed to moderate. Not affiliated with Discord or Sunbird.

## Authors

Made by **9at** and **Claude**. Anyone is free to use, change and share this plugin, with no conditions.
