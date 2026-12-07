const fs = require("node:fs");
const path = require("node:path");
const vm = require("node:vm");

const root = path.join(__dirname, "..");
const { CONTENT, INVITATION_LABELS, getInvitationFamily } = vm.runInNewContext(
  `${fs.readFileSync(path.join(root, "invitation-data.js"), "utf8")}\n({ CONTENT, INVITATION_LABELS, getInvitationFamily })`
);

function clean(text) {
  return text.replace(/<[^>]*>/g, "").replaceAll("&amp;", "&").replace(/\p{Extended_Pictographic}\uFE0F?|[✦★]/gu, "").trim();
}

function buildVideoSlides(language) {
  const t = CONTENT[language];
  const labels = INVITATION_LABELS[language];
  const slides = [
    {
      id: "families",
      title: t.lotusCoupleTitle,
      image: "images/anime-couture-cover.webp",
      seconds: 12,
      date: labels.allEventsDate,
      families: ["groom", "bride"].map(person => {
        const family = getInvitationFamily(person, language);
        return { role: family.title, name: family.name, parents: person === "groom" ? t.welcomeLeftParents : t.welcomeRightParents };
      }),
      blocks: []
    },
    ...t.events.map((event, index) => ({
      id: event.id,
      title: event.title,
      image: event.image,
      seconds: [9, 9, 10, 12, 8][index],
      blocks: [
        { label: event.date, text: event.time },
        { label: t.venueLabel, text: event.venue },
        { label: t.attireLabel, text: event.attire }
      ]
    }))
  ];
  return slides.map(slide => {
    const blocks = slide.blocks.map(block => ({ label: clean(block.label), text: clean(block.text) }));
    return {
      ...slide,
      title: clean(slide.title),
      blocks,
      kicker: labels.invitation,
      footer: `${t.lotusCoupleTitle}  |  ${labels.times}`
    };
  });
}

module.exports = { buildVideoSlides };
if (require.main === module) {
  fs.writeFileSync(process.argv[2], JSON.stringify({ en: buildVideoSlides("en"), hi: buildVideoSlides("hi") }));
}
