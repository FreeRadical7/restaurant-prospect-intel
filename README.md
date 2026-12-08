# Restaurant Prospect Intel

Researches a restaurant for a Shipday sales call: owner, contacts, POS, delivery, catering, group ownership and a call script.

## Run it on your computer (Windows or Mac)

You need [Google Chrome](https://www.google.com/chrome/). If Chrome isn't installed on Windows, Microsoft Edge is used instead.

- **Windows:** double-click `Start Restaurant Prospect Intel.cmd`.
- **Mac:** double-click `Start Restaurant Prospect Intel.command`.
  - The first time, macOS blocks it because it was downloaded and isn't from an identified developer. Open **System Settings → Privacy & Security**, scroll down, click **Open Anyway** next to the launcher's name, and confirm. On older macOS, right-click the file and choose **Open** instead.
  - If macOS says the file can't be run (a copy that didn't come from the zip below), run `chmod +x` in Terminal, followed by a space and the file dragged into the window, then press Return.

The first start sets up what the app needs, which takes a minute or two.

- **Node.js:** if the computer doesn't already have Node.js 20 or newer, the launcher downloads its own copy into the app's data folder. It doesn't need admin rights, doesn't change anything else on the computer, and is checked against Node.js's published checksums before it's used.
- **Packages:** then it installs the app's packages.

Then the app opens in its own Chrome window.

- **API key:** the first time, the app asks for an Anthropic API key. Create one at [console.anthropic.com](https://console.anthropic.com/settings/keys). Lookups are billed to that API account. The key is saved on your computer only. To change it, use **API key** at the bottom of the page.
- **Research tab:** lookups open pages in a second tab of the same Chrome window. If Google shows a robot check there, complete it. Searches fall back to DuckDuckGo when Google blocks them.
- **Quitting:** close the Chrome window. Keep the small terminal window open while you use the app.

Starting it a second time while it's open just switches to the open window.

## Run it in the Claude desktop app

Open the published artifact in the Claude desktop app. Lookups then use the app's browser and your Claude plan, and no API key is needed.

## Sharing the local app

Run `npm run package` to build `dist/Restaurant Prospect Intel.zip`. Send that zip and have them unzip it and double-click the launcher for their computer.

- **What's in it:** only what the app runs, with no `node_modules` or tests. Its packages are installed on first start.
- **Mac launcher:** it unzips ready to double-click, with no `chmod` step.
- **Nothing personal:** your API key and search history are stored in your user folder, not in the app's folder, so the zip never contains them.
- **Their own key:** have them create their own Anthropic API key, so their lookups are billed to their account.
