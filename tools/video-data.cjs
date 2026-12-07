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
      title: t.lotusCoupleTitle,
      image: "images/anime-couture-cover.webp",
      blocks: [
        { label: labels.allEventsDate, text: t.heroSubtitle },
        { label: t.welcomeLeftName, text: t.welcomeLeftParents },
        { label: t.welcomeRightName, text: t.welcomeRightParents }
      ]
    },
    ...["groom", "bride"].map(person => {
      const family = getInvitationFamily(person, language);
      return {
        title: family.title,
        blocks: [
          { label: family.name, text: family.parents },
          { label: labels.elders, text: family.grandparents.join("\n") },
          { label: labels.siblings, text: family.siblings.join("\n") },
          { label: t.venueLabel, text: family.address }
        ]
      };
    }),
    ...t.events.map(event => ({
      id: event.id,
      title: event.title,
      image: event.image,
      blocks: [
        { label: event.date, text: event.time },
        { label: t.venueLabel, text: event.venue },
        { label: t.attireLabel, text: event.attire }
      ]
    })),
    {
      title: t.venueTitle,
      blocks: t.venues.filter(venue => venue.mapUrl).map(venue => ({ label: venue.title, text: venue.body }))
    },
    {
      title: t.blessTitle,
      blocks: [{ label: t.lotusCoupleTitle, text: t.blessDesc }, { label: "", text: t.footerLine1 }]
    }
  ];
  return slides.map(slide => {
    const blocks = slide.blocks.map(block => ({ label: clean(block.label), text: clean(block.text) }));
    const words = [slide.title, ...blocks.flatMap(block => [block.label, block.text])].join(" ").trim().split(/\s+/).length;
    return {
      ...slide,
      title: clean(slide.title),
      blocks,
      seconds: Math.max(12, Math.ceil(words / 2.5)),
      kicker: labels.invitation,
      footer: `${t.lotusCoupleTitle}  |  ${labels.times}`
    };
  });
}

module.exports = { buildVideoSlides };
if (require.main === module) {
  fs.writeFileSync(process.argv[2], JSON.stringify({ en: buildVideoSlides("en"), hi: buildVideoSlides("hi") }));
}
