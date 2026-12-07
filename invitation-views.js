(() => {
  const view = document.body.dataset.view;
  const isVideo = view === "video";
  let language = "en";
  const languageButton = document.getElementById("viewLanguageBtn");

  function parentNames(t) {
    return `<div class="parents-names">
      <p><strong>${t.welcomeLeftName}</strong>${t.welcomeLeftParents}</p>
      <p><strong>${t.welcomeRightName}</strong>${t.welcomeRightParents}</p>
    </div>`;
  }

  function eventCard(event, t) {
    return `<article class="ceremony-card" data-event-id="${event.id}">
      <img class="ceremony-illustration" src="${event.image}" width="768" height="768" loading="lazy" alt="" />
      <p class="ceremony-date">${event.date}</p>
      <h3>${event.title}</h3>
      <dl class="event-details">
        <div><dt>${t.timeLabel}</dt><dd>${event.time}</dd></div>
        <div><dt>${t.venueLabel}</dt><dd>${event.venue}</dd></div>
        <div><dt>${t.attireLabel}</dt><dd>${event.attire}</dd></div>
      </dl>
    </article>`;
  }

  function renderPamphlet(t, labels) {
    const twoDay = view === "two-day";
    const allEvents = view === "all-events";
    const events = getInvitationEvents(view, language);
    const families = ["groom", "bride"].map(person => getInvitationFamily(person, language));
    document.getElementById("invitationContent").innerHTML = `
      <header class="pamphlet-intro">
        <img class="wedding-canopy" src="images/wedding-canopy.svg?v=2" width="1000" height="260" alt="" aria-hidden="true" />
        <p class="invitation-kicker">॥ ॐ श्री गणेशाय नमः ॥</p>
        <p class="invitation-kicker">${labels.invitation}</p>
        <h1>${t.lotusCoupleTitle}</h1>
        <p class="pamphlet-date">${allEvents ? labels.allEventsDate : twoDay ? labels.twoDayDate : labels.weddingDayDate}</p>
        <p class="invitation-message">${allEvents ? t.heroSubtitle : twoDay ? labels.twoDayIntro : labels.weddingDayIntro}</p>
        ${parentNames(t)}
      </header>
      <section>
        <h2>${t.eventsTitle}</h2>
        <p class="time-note">${labels.times}</p>
        <div class="event-grid ${events.length === 1 ? "single-event" : ""}">${events.map(event => eventCard(event, t)).join("")}</div>
      </section>
      <section class="family-section">
        <h2>${labels.families}</h2>
        <div class="family-dedications">${families.map(family => `
          <article class="family-dedication">
            <h3>${family.title}</h3>
            <p class="family-full-name">${family.name}</p>
            <p><span class="dedication-label">${labels.elders}</span>${family.grandparents.join("<br>")}</p>
            <p><span class="dedication-label">${labels.siblings}</span>${family.siblings.join("<br>")}</p>
          </article>`).join("")}</div>
      </section>
      <section>
        <h2>${labels.locations}</h2>
        <div class="venue-locations">
          <p><strong>${labels.groomHome}</strong> — ${t.groomBack.address.replace(/^📍\s*/, "")}</p>
          <p><strong>${labels.farmhouse}</strong></p>
        </div>
      </section>
      <footer class="pamphlet-blessing"><p>${t.blessDesc}</p><p>${t.footerLine1}</p></footer>`;
    document.getElementById("viewPrintBtn").textContent = labels.print;
    document.getElementById("viewImageBtn").textContent = labels.downloadImage;
    document.getElementById("imageDownloadStatus").textContent = "";
  }

  async function downloadPamphletImage() {
    const labels = INVITATION_LABELS[language];
    const button = document.getElementById("viewImageBtn");
    const printButton = document.getElementById("viewPrintBtn");
    const status = document.getElementById("imageDownloadStatus");
    let copy;
    button.disabled = printButton.disabled = languageButton.disabled = true;
    status.textContent = labels.preparingImage;
    try {
      await document.fonts.ready;
      copy = document.getElementById("invitationContent").cloneNode(true);
      copy.removeAttribute("id");
      copy.classList.add("pamphlet-export");
      copy.setAttribute("aria-hidden", "true");
      copy.inert = true;
      const images = Array.from(copy.querySelectorAll("img"));
      images.forEach(image => { image.loading = "eager"; });
      document.body.appendChild(copy);
      await Promise.all(images.map(image => image.decode()));
      const blob = await htmlToImage.toBlob(copy, {
        pixelRatio: 2,
        backgroundColor: "#fffcf6",
        style: { position: "static", left: "auto", top: "auto" }
      });
      if (!blob) throw new Error("The image renderer returned an empty PNG.");
      const url = URL.createObjectURL(blob);
      const link = document.createElement("a");
      link.href = url;
      link.download = `Sumit-Anjali-${view}-${language}.png`;
      document.body.appendChild(link);
      link.click();
      link.remove();
      setTimeout(() => URL.revokeObjectURL(url), 60000);
      status.textContent = labels.imageReady;
    } catch (error) {
      console.error("Pamphlet image could not be created.", error);
      status.textContent = labels.imageError;
    } finally {
      if (copy) copy.remove();
      button.disabled = printButton.disabled = languageButton.disabled = false;
    }
  }

  function renderVideo(t, labels) {
    const player = document.getElementById("invitationVideo");
    const source = `media/invitation-${language}.mp4?v=3`;
    document.getElementById("videoTitle").textContent = `${t.lotusCoupleTitle} — ${labels.video}`;
    document.getElementById("videoHelp").textContent = labels.videoHelp;
    document.getElementById("videoError").textContent = "";
    player.setAttribute("aria-label", labels.video);
    player.pause();
    player.poster = `images/invitation-film-${language}.webp?v=3`;
    player.src = source;
    player.load();
    const download = document.getElementById("videoDownload");
    download.href = source;
    download.textContent = labels.downloadVideo;
    document.getElementById("videoSchedule").textContent = labels.allEvents;
  }

  function render() {
    const t = CONTENT[language];
    const labels = INVITATION_LABELS[language];
    document.documentElement.lang = language;
    document.title = `${t.lotusCoupleTitle} — ${isVideo ? labels.video : view === "all-events" ? labels.allEventsDate : view === "two-day" ? labels.twoDayDate : labels.weddingDayDate}`;
    languageButton.textContent = language === "en" ? "हिन्दी" : "English";
    languageButton.lang = language === "en" ? "hi" : "en";
    document.getElementById("homeLink").textContent = labels.full;
    const links = document.getElementById("viewLinks");
    links.innerHTML = renderInvitationLinks(language, `${view}.html`);
    links.setAttribute("aria-label", labels.versions);
    if (isVideo) {
      renderVideo(t, labels);
    } else {
      renderPamphlet(t, labels);
    }
  }

  languageButton.addEventListener("click", () => {
    language = language === "en" ? "hi" : "en";
    render();
  });

  if (isVideo) {
    document.getElementById("invitationVideo").addEventListener("error", event => {
      console.error("Invitation video could not be loaded.", event.target.error);
      document.getElementById("videoError").textContent = INVITATION_LABELS[language].videoError;
    });
  } else {
    document.getElementById("viewPrintBtn").addEventListener("click", () => window.print());
    document.getElementById("viewImageBtn").addEventListener("click", downloadPamphletImage);
  }
  render();
})();
