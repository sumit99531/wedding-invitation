(() => {
  const view = document.body.dataset.view;
  const isSlideshow = view === "slideshow";
  const isVideo = view === "video";
  let language = "en";
  let slides = [];
  let slideIndex = 0;
  let playing = false;
  let slideTimer;
  let soundOn = false;
  let audioError = false;
  let audioContext;
  let masterGain;
  const languageButton = document.getElementById("viewLanguageBtn");

  function parentNames(t) {
    return `<div class="parents-names">
      <p><strong>${t.welcomeLeftName}</strong>${t.welcomeLeftParents}</p>
      <p><strong>${t.welcomeRightName}</strong>${t.welcomeRightParents}</p>
    </div>`;
  }

  function familyCard(t, person) {
    const family = person === "groom" ? t.groomBack : t.brideBack;
    return `<article class="family-card" data-person="${person}">
      <h3>${family.tag}</h3>
      ${renderFamilyTree(family, person)}
    </article>`;
  }

  function eventCard(event, t, detailed = false) {
    return `<article class="ceremony-card" data-event-id="${event.id}">
      ${detailed ? "" : `<img class="ceremony-illustration" src="${event.image}" width="768" height="768" loading="lazy" alt="" />`}
      <p class="ceremony-date">${event.date}</p>
      <h3>${event.title}</h3>
      ${detailed ? `<p>${event.ritualNote}</p>` : ""}
      <dl class="event-details">
        <div><dt>${t.timeLabel}</dt><dd>${event.time}</dd></div>
        <div><dt>${t.venueLabel}</dt><dd>${event.venue}</dd></div>
        <div><dt>${t.attireLabel}</dt><dd>${event.attire}</dd></div>
      </dl>
      ${detailed ? `<a href="${event.mapUrl}" target="_blank" rel="noopener noreferrer">${t.openMapBtn} ↗</a>` : ""}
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

  function buildSlides(t, labels) {
    return [
      {
        id: "welcome",
        title: t.lotusCoupleTitle,
        html: `<div class="slide-layout">
          <img class="slide-image" src="images/anime-couture-cover.webp" width="768" height="1145" alt="${t.lotusCoupleTitle}" />
          <div><p class="invitation-kicker">॥ ॐ श्री गणेशाय नमः ॥</p><p>${t.lotusSubMantra}</p><h2>${t.lotusCoupleTitle}</h2>
            <p><strong>${t.heroDateBanner}</strong></p><p>${t.heroSubtitle}</p>${parentNames(t)}</div>
        </div>`
      },
      {
        id: "groom",
        title: t.groomRole,
        html: `<h2>${t.groomRole}</h2><p class="slide-traits">${t.groomTraits.join(" · ")}</p>${familyCard(t, "groom")}`
      },
      {
        id: "bride",
        title: t.brideRole,
        html: `<h2>${t.brideRole}</h2><p class="slide-traits">${t.brideTraits.join(" · ")}</p>${familyCard(t, "bride")}`
      },
      ...t.events.map(event => ({
        id: event.id,
        title: event.title,
        html: `<div class="slide-layout">
          <img class="slide-image" src="${event.image}" width="768" height="768" decoding="async" alt="${event.title}" />
          <div><h2>${event.date}</h2>${eventCard(event, t, true)}<p class="time-note">${labels.times}</p></div>
        </div>`
      })),
      {
        id: "venues",
        title: t.venueTitle,
        html: `<h2>${t.venueTitle}</h2><p>${t.venueDesc}</p>${t.venues.map(venue => `
          <section class="venue-summary"><h3>${venue.title}</h3><p>${venue.body}</p>
            ${venue.mapUrl ? `<a href="${venue.mapUrl}" target="_blank" rel="noopener noreferrer">${t.openMapBtn} ↗</a>` : ""}
          </section>`).join("")}`
      },
      {
        id: "blessings",
        title: t.blessTitle,
        html: `<h2>${t.blessTitle}</h2><p>${t.blessDesc}</p><p>${t.footerLine1}</p><p>${t.footerLine2}</p>
          <a href="index.html">${labels.full}</a>`
      }
    ];
  }

  function updateControls() {
    const labels = INVITATION_LABELS[language];
    const previous = document.getElementById("previousSlideBtn");
    const next = document.getElementById("nextSlideBtn");
    const play = document.getElementById("playSlideshowBtn");
    const sound = document.getElementById("slideshowSoundBtn");
    previous.textContent = labels.previous;
    previous.disabled = slideIndex === 0;
    next.textContent = labels.next;
    next.disabled = slideIndex === slides.length - 1;
    play.textContent = playing ? labels.pause : slideIndex === slides.length - 1 ? labels.replay : labels.play;
    play.setAttribute("aria-pressed", String(playing));
    sound.textContent = soundOn ? labels.soundOn : labels.soundOff;
    sound.setAttribute("aria-pressed", String(soundOn));
    document.getElementById("slideshowError").textContent = audioError ? labels.soundError : "";
  }

  function pauseSlideshow() {
    playing = false;
    clearTimeout(slideTimer);
    updateControls();
  }

  function queueNextSlide() {
    clearTimeout(slideTimer);
    if (!playing) return;
    const words = document.getElementById("slideshowStage").textContent.trim().split(/\s+/).length;
    slideTimer = setTimeout(() => showSlide(slideIndex + 1, true), Math.max(10000, Math.ceil(words / 3) * 1000));
  }

  function showSlide(index, chime = false) {
    slideIndex = index;
    const slide = slides[slideIndex];
    const labels = INVITATION_LABELS[language];
    document.getElementById("slideshowStage").innerHTML = `<section class="slide" data-slide-id="${slide.id}" aria-label="${slide.title}">${slide.html}</section>`;
    document.getElementById("slideStatus").textContent = `${labels.slide} ${slideIndex + 1} ${labels.of} ${slides.length} — ${slide.title}`;
    const progress = document.getElementById("slideshowProgress");
    progress.value = slideIndex + 1;
    progress.max = slides.length;
    if (slideIndex === slides.length - 1) playing = false;
    updateControls();
    queueNextSlide();
    if (chime) void playChime();
  }

  async function playChime() {
    if (!soundOn) return;
    try {
      const AudioContextType = window.AudioContext || window.webkitAudioContext;
      if (!AudioContextType) throw new Error("Web Audio is not supported.");
      if (!audioContext || audioContext.state === "closed") {
        audioContext = new AudioContextType();
        masterGain = audioContext.createGain();
        masterGain.connect(audioContext.destination);
      }
      if (audioContext.state === "suspended") await audioContext.resume();
      if (!soundOn) return;
      const now = audioContext.currentTime;
      masterGain.gain.setValueAtTime(1, now);
      [660, 990, 1320].forEach((frequency, index) => {
        const oscillator = audioContext.createOscillator();
        const gain = audioContext.createGain();
        oscillator.frequency.setValueAtTime(frequency, now);
        gain.gain.setValueAtTime(0.055 / (index + 1), now);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + 1.4);
        oscillator.connect(gain);
        gain.connect(masterGain);
        oscillator.start(now);
        oscillator.stop(now + 1.45);
      });
    } catch (error) {
      console.warn("Slideshow sound could not be enabled.", error);
      soundOn = false;
      audioError = true;
      updateControls();
    }
  }

  function render() {
    const t = CONTENT[language];
    const labels = INVITATION_LABELS[language];
    document.documentElement.lang = language;
    document.title = `${t.lotusCoupleTitle} — ${isSlideshow ? labels.slideshow : isVideo ? labels.video : view === "all-events" ? labels.allEventsDate : view === "two-day" ? labels.twoDayDate : labels.weddingDayDate}`;
    languageButton.textContent = language === "en" ? "हिन्दी" : "English";
    languageButton.lang = language === "en" ? "hi" : "en";
    document.getElementById("homeLink").textContent = labels.full;
    const links = document.getElementById("viewLinks");
    links.innerHTML = renderInvitationLinks(language, `${view}.html`);
    links.setAttribute("aria-label", labels.versions);
    if (isVideo) {
      renderVideo(t, labels);
    } else if (isSlideshow) {
      slides = buildSlides(t, labels);
      document.getElementById("slideshowTitle").textContent = t.lotusCoupleTitle;
      document.getElementById("slideshowHelp").textContent = labels.slideshowHelp;
      document.getElementById("soundHelp").textContent = labels.soundHelp;
      document.getElementById("slideshowControls").setAttribute("aria-label", labels.controls);
      document.getElementById("slideshowStage").setAttribute("aria-label", t.lotusCoupleTitle);
      document.getElementById("slideshowStage").setAttribute("aria-roledescription", labels.slideshow);
      document.getElementById("slideshowProgress").setAttribute("aria-label", labels.progress);
      showSlide(slideIndex);
    } else {
      renderPamphlet(t, labels);
    }
  }

  languageButton.addEventListener("click", () => {
    language = language === "en" ? "hi" : "en";
    render();
  });

  if (isSlideshow) {
    document.getElementById("previousSlideBtn").addEventListener("click", () => showSlide(slideIndex - 1, true));
    document.getElementById("nextSlideBtn").addEventListener("click", () => showSlide(slideIndex + 1, true));
    document.getElementById("playSlideshowBtn").addEventListener("click", () => {
      if (playing) {
        pauseSlideshow();
      } else {
        playing = true;
        showSlide(slideIndex === slides.length - 1 ? 0 : slideIndex, true);
      }
    });
    document.getElementById("slideshowSoundBtn").addEventListener("click", () => {
      soundOn = !soundOn;
      audioError = false;
      if (!soundOn && audioContext && masterGain) masterGain.gain.setTargetAtTime(0, audioContext.currentTime, 0.03);
      updateControls();
      if (soundOn) void playChime();
    });
    document.getElementById("slideshowControls").addEventListener("keydown", event => {
      if (event.key === "ArrowLeft" && slideIndex > 0) {
        event.preventDefault();
        showSlide(slideIndex - 1, true);
      } else if (event.key === "ArrowRight" && slideIndex < slides.length - 1) {
        event.preventDefault();
        showSlide(slideIndex + 1, true);
      }
    });
    document.addEventListener("visibilitychange", () => {
      if (document.hidden) pauseSlideshow();
    });
    window.addEventListener("pagehide", () => {
      pauseSlideshow();
      if (audioContext) void audioContext.close().catch(error => console.warn("Slideshow audio cleanup failed.", error));
    });
  } else if (isVideo) {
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
