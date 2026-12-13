/* Perilaku gerak (GSAP) — animasi sederhana dan konsisten untuk seluruh
   halaman: konten muncul dengan memudar sambil naik sedikit, sekali saja.
   Tanpa efek geser kiri-kanan, tanpa parallax horizontal. Semua efek hanya
   transform/opacity dan dibatalkan bila pengguna meminta gerak minimal. */
import gsap from 'gsap';
import { ScrollTrigger } from 'gsap/ScrollTrigger';

gsap.registerPlugin(ScrollTrigger);

const reduce = matchMedia('(prefers-reduced-motion: reduce)').matches;

if (!reduce) {
  const EASE = 'power2.out';
  const SCRUB = 0.5;

  /* Di ponsel, bilah URL berubah tinggi dan memicu refresh yang membuat
     posisi pemicu melompat. */
  ScrollTrigger.config({ ignoreMobileResize: true });

  const intro = document.querySelector<HTMLElement>('[data-hero]');
  const indexFoot = document.querySelector<HTMLElement>('.index-foot');

  /* 1 · Hero: baris-baris memudar naik saat tirai pembuka terangkat */
  if (intro) {
    gsap.from(intro.children, {
      y: 24,
      autoAlpha: 0,
      duration: 0.7,
      stagger: 0.08,
      ease: EASE,
      delay: 1.1,
    });

    /* 2 · Saat bergulir, konten hero memudar tenang dan strip indeks menyusul */
    const sceneTl = gsap.timeline({
      defaults: { ease: 'none' },
      scrollTrigger: {
        trigger: '.hero',
        start: 'top top',
        end: 'bottom 60%',
        scrub: SCRUB,
      },
    });
    sceneTl.to(intro, { y: -40, autoAlpha: 0, duration: 1 }, 0);
    if (indexFoot) sceneTl.to(indexFoot, { y: 16, autoAlpha: 0, duration: 0.6 }, 0.1);
  }

  /* 3 · Judul section: memudar naik sekali */
  gsap.utils.toArray<HTMLElement>('[data-reveal]').forEach((el) => {
    gsap.from(el, {
      y: 24,
      autoAlpha: 0,
      duration: 0.7,
      ease: EASE,
      clearProps: 'all',
      scrollTrigger: { trigger: el, start: 'top 88%', once: true },
    });
  });

  /* 4 · Grid dan daftar: anak-anak memudar naik berurutan */
  gsap.utils.toArray<HTMLElement>('[data-stagger]').forEach((group) => {
    gsap.from(group.children, {
      y: 28,
      autoAlpha: 0,
      duration: 0.7,
      stagger: 0.08,
      ease: EASE,
      clearProps: 'all',
      scrollTrigger: { trigger: group, start: 'top 85%', once: true },
    });
  });

  /* 5 · Kartu "Yang saya kerjakan": kartu naik berurutan sementara sketsa
     di dalamnya membesar tipis ke ukuran penuh */
  const capGrid = document.querySelector<HTMLElement>('.cap-grid');
  if (capGrid) {
    const cards = gsap.utils.toArray<HTMLElement>('.cap-card', capGrid);
    const visuals = cards
      .map((card) => card.querySelector<HTMLElement>('.cap-visual'))
      .filter((el): el is HTMLElement => Boolean(el));
    gsap.from(cards, {
      y: 34, autoAlpha: 0, duration: 0.75, stagger: 0.09, ease: EASE,
      clearProps: 'all',
      scrollTrigger: { trigger: capGrid, start: 'top 85%', once: true },
    });
    gsap.from(visuals, {
      scale: 1.06, duration: 0.9, stagger: 0.09, ease: EASE,
      clearProps: 'transform',
      scrollTrigger: { trigger: capGrid, start: 'top 85%', once: true },
    });
  }

  /* 6 · Angka: hitung naik saat terlihat */
  gsap.utils.toArray<HTMLElement>('[data-count]').forEach((el) => {
    const raw = el.dataset.count ?? '';
    const end = parseFloat(raw);
    const dec = (raw.split('.')[1] || '').length;
    const state = { v: 0 };
    el.textContent = (0).toFixed(dec);
    gsap.to(state, {
      v: end,
      duration: 1.4,
      ease: EASE,
      scrollTrigger: { trigger: el, start: 'top 92%', once: true },
      onUpdate: () => {
        el.textContent = state.v.toFixed(dec);
      },
    });
  });

  /* 7 · Posisi pemicu dihitung ulang setelah font dan gambar termuat */
  const refresh = () => ScrollTrigger.refresh();
  addEventListener('load', refresh);
  document.fonts?.ready.then(refresh).catch(() => {});
  setTimeout(refresh, 1200);
}
