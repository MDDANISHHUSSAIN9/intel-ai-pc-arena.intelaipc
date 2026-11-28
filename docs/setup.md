# Installation and local setup

You need Git, Python 3, and a modern browser. The repository contains the ready-to-serve site, so there is no package installation or build command.

1. Clone the repository and open its directory.

   ```sh
   git clone https://github.com/MDDANISHHUSSAIN9/intel-ai-pc-arena.intelaipc.git
   cd intel-ai-pc-arena.intelaipc
   ```

2. Start a local web server from the repository root.

   ```sh
   python -m http.server 8000 --bind 127.0.0.1 --directory dist
   ```

   Use `python3` on systems that use that command for Python 3, or `py -3` with the Windows Python launcher.

3. Open [the local arena](http://127.0.0.1:8000/) and select **Start Your Journey**. Keep the terminal open while using the site. Press **Ctrl+C** in the terminal to stop the server.

Serve `dist/` over HTTP because the pages use root-relative links. An internet connection is needed to load the third-party styles, fonts, icons, and charts from their CDNs.

[Back to the project README](../README.md)
