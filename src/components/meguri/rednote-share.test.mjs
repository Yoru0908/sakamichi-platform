import { test } from "node:test";
import assert from "node:assert/strict";
import { REDNOTE_POST_URL, shareRednotePhoto } from "./rednote-share.ts";

test("Rednote opens the native publisher without user data or a draft override", () => {
  assert.equal(REDNOTE_POST_URL, "xhsdiscover://post");
});

const png = new File(["current preview"], "replay.png", { type: "image/png" });
const caption = "年度回放\nhttps://46log.com/miguri/replay/#z2." + "test".repeat(300);
test("Rednote offers only the selected PNG while copying the complete text and URL in the same tap", async () => {
  let resolveCopy;
  const events = [];
  const copy = text => {
    assert.equal(text, caption);
    events.push("copy");
    return new Promise(resolve => { resolveCopy = resolve; });
  };
  const result = shareRednotePhoto(png, caption, copy, {
    canShare: data => { assert.deepEqual(data, { files: [png] }); return true; },
    share: async data => {
      events.push("sheet");
      assert.deepEqual(Object.keys(data), ["files"]);
      assert.equal(data.files.length, 1);
      assert.equal(data.files[0], png);
    },
  });
  assert.deepEqual(events, ["copy", "sheet"]);
  resolveCopy(true);
  assert.deepEqual(await result, { result: "shared", copied: true });
});
test("Clipboard denial leaves the image share intact for manual paste", async () => {
  const result = await shareRednotePhoto(png, caption, async () => { throw new Error("Denied"); }, {
    canShare: () => true, share: async () => {},
  });
  assert.deepEqual(result, { result: "shared", copied: false });
});
test("Rednote cancellation never requests a download and unsupported devices can save manually", async () => {
  const share = web => shareRednotePhoto(png, caption, async () => true, web);
  const reject = name => ({ canShare: () => true, share: async () => { throw new DOMException("", name); } });
  assert.equal((await share(reject("AbortError"))).result, "cancelled");
  assert.equal((await share(reject("NotAllowedError"))).result, "fallback");
  assert.equal((await share({})).result, "fallback");
  assert.equal((await share({ canShare: () => false, share: async () => {} })).result, "fallback");
});
