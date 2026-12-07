const test = require("node:test");
const assert = require("node:assert/strict");
const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");
const { buildVideoSlides } = require("../tools/video-data.cjs");

const root = path.join(__dirname, "..");
const source = ["invitation-data.js", "family-tree.js"]
  .map(file => fs.readFileSync(path.join(root, file), "utf8"))
  .join("\n");
const { CONTENT, getInvitationEvents, getInvitationFamily, renderFamilyTree, renderInvitationLinks } = vm.runInNewContext(
  `${source}\n({ CONTENT, getInvitationEvents, getInvitationFamily, renderFamilyTree, renderInvitationLinks })`
);

function loadView(view, logger = console, globals = {}) {
  const html = fs.readFileSync(path.join(root, `${view}.html`), "utf8");
  const elements = new Map(Array.from(html.matchAll(/\bid="([^"]+)"/g), ([, id]) => [id, {
    handlers: {},
    addEventListener(event, listener) { this.handlers[event] = listener; },
    setAttribute() {},
    pause() {},
    load() {}
  }]));
  const document = { body: { dataset: { view } }, documentElement: {}, getElementById: id => elements.get(id) || null };
  vm.runInNewContext(
    fs.readFileSync(path.join(root, "invitation-data.js"), "utf8") + "\n" + fs.readFileSync(path.join(root, "invitation-views.js"), "utf8"),
    { document, console: logger, ...globals }
  );
  return { elements, document };
}

test("format navigation removes the slideshow while preserving all remaining destinations", () => {
  const pages = ["index.html", "two-day.html", "wedding-day.html", "all-events.html", "video.html"];
  assert.equal(fs.existsSync(path.join(root, "slideshow.html")), false);
  for (const language of ["en", "hi"]) {
    for (const page of pages) {
      const links = renderInvitationLinks(language, page);
      assert.deepEqual(Array.from(links.matchAll(/href="([^"]+)"/g), match => match[1]), pages);
      assert.equal((links.match(/aria-current="page"/g) || []).length, 1);
      assert.ok(links.includes(`href="${page}" aria-current="page"`));
      assert.doesNotMatch(links, /slideshow|undefined/i);
    }
  }
});

test("pamphlets show locations as non-clickable text in both languages", () => {
  for (const view of ["two-day", "wedding-day", "all-events"]) {
    const { elements } = loadView(view);
    for (const language of ["en", "hi"]) {
      if (language === "hi") elements.get("viewLanguageBtn").handlers.click();
      const html = elements.get("invitationContent").innerHTML;
      assert.doesNotMatch(html, /<a\b|maps\.app|Google Maps|मैप्स|↗/);
      assert.ok(html.includes(CONTENT[language].groomBack.address.replace(/^📍\s*/, "")));
      for (const event of getInvitationEvents(view, language)) {
        assert.ok(html.includes(event.venue), `${view}: ${event.id} venue`);
      }
    }
  }
});

test("pamphlets include only their requested celebrations in both languages", () => {
  for (const language of ["en", "hi"]) {
    assert.deepEqual(Array.from(getInvitationEvents("two-day", language), event => event.id), ["mehendi", "shaadi"]);
    assert.deepEqual(Array.from(getInvitationEvents("wedding-day", language), event => event.id), ["shaadi"]);
    assert.deepEqual(Array.from(getInvitationEvents("all-events", language), event => event.id), ["tilak", "mandap", "mehendi", "shaadi", "reception"]);
    const wedding = getInvitationEvents("wedding-day", language)[0];
    assert.equal(wedding.icsStart, "20270214T200000");
    assert.equal(wedding.icsEnd, "20270215T040000");
    assert.ok(wedding.attire.length > 0);
  }
  assert.throws(() => getInvitationEvents("unknown", "en"), /Unknown invitation view/);
});

test("PNG downloads use the selected pamphlet and language, clean up, and report rendering failures", async () => {
  for (const view of ["two-day", "wedding-day", "all-events"]) {
    for (const language of ["en", "hi"]) {
      for (const fail of [false, true]) {
        const errors = [], downloads = [], timers = [], revoked = [];
        let removed = false;
        const image = { decode: async () => {} };
        const copy = {
          removeAttribute() {}, classList: { add() {} }, setAttribute() {},
          querySelectorAll: () => [image], remove() { removed = true; }
        };
        const { elements, document } = loadView(view, { error: (...args) => errors.push(args) }, {
          htmlToImage: { toBlob: async node => {
            assert.equal(node, copy);
            assert.equal(image.loading, "eager");
            for (const id of ["viewImageBtn", "viewPrintBtn", "viewLanguageBtn"]) assert.equal(elements.get(id).disabled, true);
            if (fail) throw new Error("Canvas unavailable");
            return { type: "image/png" };
          } },
          URL: { createObjectURL: () => "blob:png", revokeObjectURL: url => revoked.push(url) },
          setTimeout: callback => timers.push(callback)
        });
        document.fonts = { ready: Promise.resolve() };
        document.body.appendChild = () => {};
        document.createElement = () => ({
          click() { downloads.push({ href: this.href, filename: this.download }); },
          remove() {}
        });
        elements.get("invitationContent").cloneNode = () => copy;
        if (language === "hi") elements.get("viewLanguageBtn").handlers.click();
        await elements.get("viewImageBtn").handlers.click();
        assert.equal(removed, true);
        for (const id of ["viewImageBtn", "viewPrintBtn", "viewLanguageBtn"]) assert.equal(elements.get(id).disabled, false);
        const status = elements.get("imageDownloadStatus").textContent;
        if (fail) {
          assert.equal(errors.length, 1);
          assert.equal(downloads.length, 0);
          assert.match(status, /PDF/);
        } else {
          assert.equal(errors.length, 0);
          assert.deepEqual(downloads, [{ href: "blob:png", filename: `Sumit-Anjali-${view}-${language}.png` }]);
          assert.match(status, /PNG/);
          assert.equal(revoked.length, 0);
          timers[0]();
          assert.deepEqual(revoked, ["blob:png"]);
        }
      }
    }
  }
});

test("family dedications preserve parents, all grandparents and both siblings without tree terminology", () => {
  for (const language of ["en", "hi"]) {
    for (const person of ["groom", "bride"]) {
      const family = CONTENT[language][`${person}Back`];
      const dedication = getInvitationFamily(person, language);
      assert.equal(dedication.name, family.fullName);
      for (const key of ["mother", "father"]) assert.ok(dedication.parents.includes(family[key]));
      for (const key of ["paternalGF", "paternalGM", "maternalGF", "maternalGM"]) assert.ok(dedication.grandparents.some(pair => pair.includes(family[key])));
      assert.ok(dedication.siblings.some(sibling => sibling.includes(person === "groom" ? family.elderBro : family.elderSis)));
      assert.ok(dedication.siblings.some(sibling => sibling.includes(family.youngerBro)));
      assert.doesNotMatch(JSON.stringify(dedication), /TREE|undefined|Older/);
    }
  }
  assert.throws(() => getInvitationFamily("unknown", "en"), /Unknown family/);
});

test("one-minute film opens with both families then exactly five event dates", () => {
  for (const language of ["en", "hi"]) {
    const slides = buildVideoSlides(language);
    assert.deepEqual(slides.map(slide => slide.id), ["families", "tilak", "mandap", "mehendi", "shaadi", "reception"]);
    assert.equal(slides.reduce((total, slide) => total + slide.seconds, 0), 60);
    for (const [index, person] of ["groom", "bride"].entries()) {
      const family = getInvitationFamily(person, language);
      assert.equal(slides[0].families[index].name, family.name);
      assert.ok(slides[0].families[index].parents.includes(family.parents));
    }
    for (const event of CONTENT[language].events) {
      const slide = slides.find(slide => slide.id === event.id);
      assert.equal(slide.image, event.image);
      assert.deepEqual(slide.blocks.map(block => block.text), [event.time, event.venue, event.attire]);
      assert.ok(slide.seconds >= 8);
    }
    assert.doesNotMatch(JSON.stringify(slides), /<strong>|undefined/);
  }
});

test("video page initializes without print controls, switches language and reports media failures", () => {
  const errors = [];
  const { elements, document } = loadView("video", { error: (...args) => errors.push(args) });
  const player = elements.get("invitationVideo");
  assert.equal(player.src, "media/invitation-en.mp4?v=3");
  assert.equal(player.poster, "images/invitation-film-en.webp?v=3");
  elements.get("viewLanguageBtn").handlers.click();
  assert.equal(document.documentElement.lang, "hi");
  assert.equal(player.src, "media/invitation-hi.mp4?v=3");
  assert.equal(player.poster, "images/invitation-film-hi.webp?v=3");
  assert.equal(elements.get("videoDownload").href, player.src);
  player.handlers.error({ target: { error: new Error("Media unavailable") } });
  assert.equal(errors.length, 1);
  assert.match(elements.get("videoError").textContent, /MP4/);
});

test("family trees render three partner links, separate generations and consistent English labels", () => {
  for (const person of ["groom", "bride"]) {
    const family = CONTENT.en[`${person}Back`];
    const html = renderFamilyTree(family, person);
    assert.equal((html.match(/class="tree-partner-line"/g) || []).length, 3);
    assert.equal((html.match(/Grand<wbr>father/g) || []).length, 2);
    assert.equal((html.match(/Grand<wbr>mother/g) || []).length, 2);
    assert.match(html, /class="tree-grandparents"[\s\S]*class="tree-parents"[\s\S]*class="tree-children"/);
    assert.doesNotMatch(html, /Maternal GF|Maternal GM|Older Sister|undefined/);
    assert.ok(html.includes(person === "groom" ? "Elder Brother" : "Elder Sister"));
    assert.ok(html.includes(family.fullName));
  }
});

test("Hindi family rendering preserves all relatives and the elder sibling", () => {
  for (const person of ["groom", "bride"]) {
    const family = CONTENT.hi[`${person}Back`];
    const html = renderFamilyTree(family, person);
    for (const key of ["paternalGF", "paternalGM", "maternalGF", "maternalGM", "father", "mother", "fullName", "youngerBro"]) {
      assert.ok(html.includes(family[key]), `${person}: ${key}`);
    }
    assert.ok(html.includes(person === "groom" ? family.elderBro : family.elderSis));
    assert.doesNotMatch(html, /undefined/);
  }
});
