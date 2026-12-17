# Fotograma

Record a screen or window, or open an existing GIF. Remove near-duplicate frames, adjust timing and add arrows, shapes or text. Preview the file size, then copy the animation or save it as a GIF. Fotograma processes everything locally and supports English and Brazilian Portuguese.

**[Download Fotograma for Windows x64](https://github.com/ericmilaneze/fotograma/releases/latest/download/Fotograma.exe)** · [Release notes](https://github.com/ericmilaneze/fotograma/releases/latest) · [Build for the browser](#build-for-the-browser)

![Fotograma showing the sailboat example with 32 frames, 14 distinct frames and a 97.8 KB export on the Save GIF button](docs/editor.png)

## Try it

Open **Fotograma.exe** directly. The Windows app is portable and unsigned, so Windows may display a warning. To start with your own GIF, drop it onto the window or use **Open with** in File Explorer. Use the language menu in the header to switch between **EN** and **PT-BR**.

To try the built-in sailboat example, launch Fotograma without a file.

1. Switch from **All** to **Distinct**. At the default 4% threshold, the example goes from 32 frames (3.2 seconds) to 14 (1.4 seconds). Check the frame count and duration below the filename.
2. Click **Annotate**, select **Arrow**, drag on the first frame and press Esc to return to the editor.
3. Check the size on **Save GIF**. Click it to save the 14 visible frames, or use **Copy GIF** to paste the animation into another app.

[Record a screen](#record-a-screen-or-window) · [Annotate frames](#annotate-frames) · [Copy a GIF](#copy-an-animated-gif) · [Check file size](#check-the-file-size-before-saving) · [Filter frames](#trim-a-gif-without-deleting-frames) · [Edit timing](#edit-timing-and-playback)

## Build for the browser

Download **Source code (zip)** from the [latest release](https://github.com/ericmilaneze/fotograma/releases/latest) and extract it. With Node.js 24 and npm installed, run these commands in the extracted folder that contains `package.json`.

```sh
npm ci
npm run build
```

Open the generated **Fotograma.html** in a recent version of Chrome or Edge. The page works offline and can be moved on its own.

## Record a screen or window

1. Click **Record screen** and choose a screen or a window. In Chrome or Edge, use the browser's sharing picker.
2. In the Windows app, choosing a screen opens a crosshair on that monitor. Drag to draw a rectangle. Drag inside it to move it, pull an edge or corner to resize it, or drag outside to draw a new rectangle. Click **Use area** or press Enter to confirm. Esc returns to the previous selection. **Select area on screen** reopens the current crop. The same mouse controls work on the still preview for screens, windows and browsers. **Full area** resets the crop. The monitor shows the selected source dimensions and the preview shows the scaled GIF dimensions.
3. Choose **FPS**, **Maximum resolution** and **GIF quality**. Leave **Until I stop** selected for manual recording, or choose a timer of 3, 5, 10 or 15 seconds. Click **Start recording**. You have two seconds to switch to the content. The Windows app minimizes automatically. In a browser, move the editor outside the recorded area.
4. On Windows, drag the floating timer by its grip. Click **Pause** and **Resume** to skip a stretch of time. **Stop** opens the captured frames for editing, even while paused. You can also press **Ctrl+Shift+F9** or click the Fotograma icon in the system tray. In the browser, use **Pause**, **Resume** and **Stop and edit** in the recording dialog.
5. Review the frames and click **Save GIF**. To discard a take while recording, return to the recording dialog and click **Cancel** or press Esc.

The floating toolbar appears when the first frame is captured. Its timer and the optional recording limit both exclude pauses. Fotograma places the toolbar outside the selected screen area when space allows, then tries another monitor. It also requests Windows capture exclusion for the toolbar before showing it. The browser edition has no separate toolbar.

### Recording settings

- **FPS** targets 5, 10 (default), 15, 20, 25 or 30 frames per second. Higher rates capture smoother motion when the source and computer can keep up.
- **Maximum resolution** keeps the original crop, halves both dimensions or fits the crop inside 1920 × 1080, 1280 × 720 (default), 854 × 480 or 640 × 360. The preview shows the actual output dimensions. Smaller crops are never enlarged.
- **GIF quality** limits the palette per frame when saving a recording. High uses up to 256 colors (default), Medium 128 and Compact 64. Fewer colors can reduce file size but may introduce visible bands in gradients. This setting does not affect GIFs opened from disk.

The selected source is shared locally from preview until you finish or cancel. Only the cropped frames enter the editor. Recording is silent. The preview estimates when memory limits may reduce the frame rate. For long takes, Fotograma keeps every other frame and halves the sampling rate each time it reaches 150 million pixels or 1,200 frames. Playback keeps the elapsed time, but brief movements can disappear. Keep the source window open and at the same size. If the capture dimensions change, recording stops.

## Annotate frames

1. Choose **Annotate** under the preview or in the zoom viewer. Use the left and right arrows to find the frame.
2. Choose a rectangle, circle, arrow or line, set **Color** and **Thickness**, then drag on the image. Circles fit inside the area you drag. For **Text**, click the image, type in the focused field and press Enter. **Font size** and stroke thickness use GIF pixels at any zoom.
3. The editor switches to **Select and move** after drawing. Drag a shape to move it, pull a corner or endpoint to resize it, or change its settings in the toolbar. Drag the lower right text handle vertically to change font size. **Delete** removes the selected annotation. **Ctrl+Z** undoes one edit. Close the viewer with Esc.

To mark a range, check the first thumbnail and Shift+click the last before opening **Annotate**. For separate frames, check each thumbnail. Draw or select one annotation and choose **Copy to selected**. The count excludes the current frame, which keeps the original. **Copy to all** also includes hidden frames. Undo reverses the whole copy in one step. Each copy can be edited independently. Copying the same annotation again updates its previous copies on the target frames.

**Distinct** compares the original pixels. Choose **All** to include annotations on otherwise hidden frames. Annotations stay editable in the current session after saving. Reopening an exported GIF shows them as part of the image.

## Copy an animated GIF

Click **Copy GIF** or press **Ctrl+C** in the editor, then paste with **Ctrl+V**. The clipboard uses the same visible frames, timing and palette as **Save GIF**. Copying keeps unsaved edits marked as unsaved. Text selections and input fields keep their usual keyboard shortcuts.

On Windows, Fotograma uses Windows PowerShell and Windows Forms to place a file and an `image/gif` stream on the clipboard. Paste into File Explorer or an app that accepts file attachments. The file lives in `%TEMP%\Fotograma-Clipboard` so it can still be pasted after closing the app. Each successful copy removes the previous file from that session and cleans up Fotograma copies older than 24 hours.

The browser edition uses the Clipboard API. If native GIF copying is unavailable, it copies HTML with an embedded GIF. Some destinations ignore embedded images or show only a still frame. In that case, use **Save GIF** and attach the file.

## Check the file size before saving

The **Save GIF** button shows **…** while the editor starts calculating the file size. A leading **~** marks an estimate based on the frames encoded so far. It disappears when the final size is ready. Hover over the size to see the exact number of bytes. Small files may go straight to the final size.

The editor prepares the GIF locally in the background using the visible frames and the recording's palette limit. Filtering, deleting or undoing changes updates the result. Changing only the frame delays normally leaves the file size unchanged. You can click **Save GIF** while the estimate is still updating. The app finishes the same export and writes the resulting bytes.

## Trim a GIF without deleting frames

1. Open a GIF and choose **Distinct**.
2. Set **Minimum difference**. The default is 4%. Watch the frame count below the filename.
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

### Local Windows shortcuts and versioning

Close Fotograma and run `npm run windows` from the project directory after installing dependencies. This builds the unpacked x64 app at `release/win-unpacked/Fotograma.exe`, checks the packaged editor and creates or refreshes **Fotograma** shortcuts on the desktop and in the current user's Start menu. The script reads both shortcuts back to verify the target and version. Press the Windows key, type **Fotograma** and press Enter to launch it.

Keep the project and the entire `release/win-unpacked` directory in place. For updates, run the same command again. The portable build is only needed for distribution. To restore just the shortcuts, run `powershell.exe -NoProfile -File shortcuts.ps1` after building.

The header in both editions displays the version from `package.json`. For a new release, run `npm version patch --no-git-tag-version` for fixes or `npm version minor --no-git-tag-version` for features. This updates the package and lockfile together. Run `npm run test:all` and `npm run windows` before committing. Git tracks individual builds between releases. Publish releases manually with a matching tag such as `v1.2.0`.

### Build commands

- `npm run build` bundles the HTML template, CSS, JavaScript, sample and GIF encoder into `Fotograma.html`.
- `npm run dist` builds the Windows x64 portable executable at `release/Fotograma.exe`. Run it on Windows with the previous executable closed.

Edit the files in `src/`. The generated HTML is overwritten on each build. The Electron entry point is `main.cjs` and `preload.cjs` exposes the desktop functions to the editor.

The Windows workflow runs `npm test` and `node test-annotations.cjs` on pushes and pull requests. A manual run also builds and tests the packaged app and uploads `Fotograma.exe` and `Fotograma.html` as a workflow artifact. Publishing a release is manual.

## Tests

Use a graphical Windows desktop with Edge, Node.js 24 and npm installed. Run `npm ci` from the project directory after cloning. Run `npm run test:all` to rebuild the HTML and run all seven suites. Each prints an `OK` line on success.

To run one suite, run `npm run build` first, then choose a command below.

- `node test-desktop.cjs` checks the displayed version against the package, opening, zoom, filtering, frame selection, editing, export and reopening. It checks that **Save GIF** aligns with **Copy GIF**, verifies the button label in both languages and compares the displayed byte count with the actual saved files after filtering and deleting frames. The shortcut `npm test` also rebuilds the HTML. This test allows 60 seconds for Electron to launch with `CI=true` and 25 seconds otherwise.
- `node test-record.cjs` captures a two-color Electron window, checks cancellation, crops the red region, moves the toolbar over it and verifies every pixel of every exported frame after automatic stop. It also tests stopping from the toolbar during a pause.
- `node test-area.cjs` opens the real screen overlay, uses a synthetic video source and invokes the registered shortcut callback. It checks reverse dragging, moving, resizing from edges and corners, confirmation, reopening, Esc, the cropped pixels, toolbar placement, Windows capture exclusion via `GetWindowDisplayAffinity`, pause timing, resuming, manual stop and cleanup without recording your desktop.
- `node test-browser.cjs` uses synthetic video in Edge to check preview scaling, dragging against the capture boundaries, corner resizing, resetting the crop, early stop, stream cleanup and playback duration after more than 15 seconds of manual recording.
- `node test-settings.cjs` records a synthetic gradient in Edge. It checks defaults, resolution presets and the frame rate warning. It verifies button alignment at 900 px, checks that the button width stays stable during estimation and compares the final byte count with the download. It also reads the exported GIF's dimensions, frame count, delays and color tables.
- `node test-copy.cjs` checks the Windows file and GIF stream, keyboard shortcut, temporary file cleanup, browser payload, permission errors and unsaved edits. It compares copied data with the saved GIF and intercepts the final clipboard write to preserve your clipboard. Pass `release/win-unpacked/Fotograma.exe` as an argument to test the packaged app.

- `node test-annotations.cjs` draws all five annotation types in Edge, checks styling, moving, resizing, copying, deletion, undo and transparent thumbnails, compares the intercepted clipboard GIF and byte count with the download, then reopens it to verify the target frames.

To check annotations manually, open the sailboat example, select frames 1 through 3, annotate frame 3 with an arrow and copy it to the selection. Step through frames 1 through 4. Only the first three should show the arrow. Move its tip on frame 2, then undo. The three arrows should align again. Save and reopen the GIF to verify the same result without selection handles.

To check actual pasting on Windows, open `sample.gif`, choose **Distinct**, click **Copy GIF**, paste into an empty folder in File Explorer and reopen the pasted file in Fotograma. Verify that all three distinct frames play.

To check the packaged editor, run `npm run dist` followed by `node test-desktop.cjs release/win-unpacked/Fotograma.exe` and `node test-area.cjs release/win-unpacked/Fotograma.exe`.

To check the Windows controls manually, display a moving sample on a screen without sensitive content. Choose **Record screen**, select that screen, drag around the sample and start a manual recording. Press **Ctrl+Shift+F9** from another app. Verify that the editor returns, shows only the selected region, plays the movement and saves a GIF matching the preview. Repeat using the tray icon and check that the icon disappears after stopping.

For a full-monitor check, drag the timer over the sample, pause for several seconds, resume and stop. Verify that the exported GIF shows the sample behind the timer with no toolbar or black rectangle and skips the pause.

## License

[MIT](LICENSE). GIF encoding uses [gifenc](https://github.com/mattdesl/gifenc). Its MIT license is included in the generated HTML.
