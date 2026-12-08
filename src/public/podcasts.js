// Podcasts section: click-to-load YouTube player.
// Each episode cover is a plain link to YouTube, so it works without JS. With JS,
// clicking it swaps in the privacy-enhanced embed, so YouTube is only contacted
// when a visitor actually presses play.

document.querySelectorAll('.episode__play-link[data-youtube-id]').forEach((link) => {
  link.addEventListener('click', (event) => {
    // Let modified clicks (new tab, new window) behave like a normal link.
    if (event.metaKey || event.ctrlKey || event.shiftKey || event.altKey || event.button !== 0) {
      return;
    }
    event.preventDefault();

    const id = encodeURIComponent(link.dataset.youtubeId);
    const iframe = document.createElement('iframe');
    iframe.className = 'episode__embed';
    iframe.src = `https://www.youtube-nocookie.com/embed/${id}?autoplay=1&rel=0`;
    // "Play episode 1: Title" becomes "Episode 1: Title"
    const label = link.getAttribute('aria-label').replace(/^Play /, '');
    iframe.title = label.charAt(0).toUpperCase() + label.slice(1);
    iframe.allow = 'autoplay; encrypted-media; picture-in-picture; fullscreen';
    iframe.referrerPolicy = 'strict-origin-when-cross-origin';

    link.replaceWith(iframe);
    iframe.focus();
  });
});
