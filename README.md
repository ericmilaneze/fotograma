# Fotograma

Inspect an animated GIF one frame at a time, filter out near duplicates and adjust how long each frame stays on screen. Fotograma runs locally on Windows or in a browser. The interface is available in English and Brazilian Portuguese.

![A sailboat animation filtered from 32 frames to 8, with a longer pause on one frame](docs/demo.gif)

## Try it

Choose a file from [Releases](https://github.com/ericmilaneze/fotograma/releases/latest).

- **Fotograma.exe** is a portable Windows x64 app. Open it directly, drop a GIF on it or choose it through **Open with** in File Explorer. The executable is unsigned.
- **Fotograma.html** is a standalone page. Download it and open it in a recent version of Chrome or Edge. It works offline.

Launch without a file to try the sailboat example. Use the language menu in the header to switch between **EN** and **PT-BR**.

## Trim a GIF without deleting frames

1. Open a GIF and choose **Distinct**.
2. Set **Minimum difference**. The default is 4%. Watch the frame count next to **Save GIF**.
3. Click **Save GIF** to export the visible frames. Switch back to **All** to see every remaining frame.

The first frame always stays. Fotograma compares each subsequent frame with the last one it kept. It counts pixels whose color or transparency changed and divides by the total pixel count. At 4%, a 100 × 100 image needs at least 400 changed pixels. Gradual movement can accumulate across skipped frames.

## Edit timing and playback

- Set a duration in milliseconds and click **Apply to all**. This includes hidden frames. Type a different duration under any thumbnail to add a pause. Use **Restore original timing** or **Undo** to revert changes.
- A frame keeps its own duration when exported. Skipped frames contribute no time. The playback speed menu only changes the preview.
- Click the main image or a thumbnail to zoom. Use the arrows to step through frames and Esc to close.
- Select frames with the checkboxes or Shift + click a range. **Select similar frames** marks the frames excluded by the current threshold. **Delete** removes selected frames from the working copy.

New durations range from 20 to 655,350 ms in 10 ms steps. GIFs with delays below 20 ms preview at 100 ms per frame. Unchanged delays are preserved on export. The editor accepts up to 10,000 frames and 160 million pixels across all frames. Opening a file from the Windows command line also has a 256 MB limit. Re-encoding frames with more colors than a GIF palette can hold may change some colors.

## Development

Use Node.js 24 and npm. Run these commands from the project directory.

```sh
npm ci
npm start
```

- `npm run build` bundles the HTML template, CSS, JavaScript, sample and GIF encoder into `Fotograma.html`.
- `npm test` launches Electron with Playwright, edits a sample GIF and reopens exported files. A graphical desktop is required.
- `npm run dist` builds the Windows x64 portable executable at `release/Fotograma.exe`. Run it on Windows with the previous executable closed.

Edit the files in `src/`. The generated HTML is overwritten on each build. The Electron entry point is `main.cjs` and `preload.cjs` exposes the desktop functions to the editor.

The Windows workflow tests changes on pushes and pull requests. A manual run also builds and tests the packaged app and uploads the two files as a workflow artifact. Publishing a release is manual.

## License

[MIT](LICENSE). GIF encoding uses [gifenc](https://github.com/mattdesl/gifenc). Its MIT license is included in the generated HTML.
