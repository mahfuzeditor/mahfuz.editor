/* ============================================================================
   PUBLISHED SITE DATA
   This is what visitors see. The Admin Dashboard's "Export for publishing"
   button generates a new version of this file (plus your uploaded media) —
   you never need to edit it by hand.
   Text in [square brackets] is a placeholder to replace from the dashboard.
   ============================================================================ */
window.SITE_DATA = {
  version: 1,
  settings: {
    siteTitle: 'Md. Mahfuz Alam',
    seoTitle: 'Md. Mahfuz Alam — Professional Video Editor',
    seoDescription: 'Short-form video editor for founders, coaches and podcasters. Clean captions, sharp hooks and retention-focused editing.',
    logo: null,
    favicon: null,
    contactEmail: '',
    whatsappNumber: '',
    whatsappDisplay: '',
    instagramHandle: '',
    instagramUrl: '',
    linkedinUrl: '',
    youtubeUrl: '',
    bookingUrl: '',
    copyright: '© {year} Md. Mahfuz Alam',
    timezone: 'Asia/Dhaka',
    timezoneLabel: 'Dhaka',
  },
  navigation: {
    brandName: 'Mahfuz Alam',
    ctaLabel: "Let's work together",
    ctaHref: '#contact',
    links: [
      { label: 'Home', href: '#top' },
      { label: 'Work', href: '#work' },
      { label: 'Services', href: '#services' },
      { label: 'About', href: '#about' },
      { label: 'Contact', href: '#contact' },
    ],
  },
  sections: {
    order: ['hero', 'showreel', 'work', 'services', 'about', 'process', 'testimonials', 'contact'],
    enabled: { hero: true, showreel: true, work: true, services: true, about: true, process: true, testimonials: true, contact: true },
  },
  hero: {
    eyebrow: 'Md. Mahfuz Alam — professional video editor',
    headline: 'I edit videos that keep people *watching.*',
    description: 'I help founders, coaches and podcasters turn raw footage into clean, story-led short-form content. Sharp hooks, clear captions and pacing built for retention.',
    primaryLabel: "Let's work together",
    primaryHref: '#contact',
    secondaryLabel: 'View my work',
    secondaryHref: '#work',
  },
  showreel: {
    eyebrow: 'Showreel',
    title: 'One minute of *my work.*',
    description: 'A quick cut of recent edits: talking-head, podcast and cinematic short-form.',
    video: 'assets/videos/sample-showreel.mp4',
    poster: 'assets/images/sample-showreel.jpg',
  },
  work: {
    eyebrow: 'Selected work',
    title: 'Selected *work.*',
    description: '',
    allLabel: 'All projects',
    ctaText: 'Like what you see?',
    ctaLabel: "Let's talk",
    ctaHref: '#contact',
    emptyText: 'New projects coming soon.',
  },
  servicesSection: { eyebrow: 'Services', title: 'What I edit.', description: '', includedLabel: 'Every edit includes' },
  about: {
    eyebrow: 'About',
    statement: "I don't add effects. I remove *distractions.*",
    bio: "I'm Md. Mahfuz Alam, a video editor based in Bangladesh. For over a year I've edited talking-head videos, podcast clips and personal-brand content for founders and creators.",
    portrait: null,
    principles: [
      { title: 'Story first', description: 'Every edit starts from the message, not the effects.' },
      { title: 'Clarity over effects', description: 'Clean captions and type that never fight the speaker.' },
      { title: 'Every second earns its place', description: 'Dead air, filler and slow starts get cut.' },
    ],
    skills: ['Storytelling', 'Captions & subtitles', 'Strategic B-roll', 'Minimal motion graphics', 'Pacing & retention'],
    software: ['Adobe Premiere Pro', 'Adobe After Effects', 'DaVinci Resolve', 'Adobe Photoshop'],
  },
  processSection: {
    eyebrow: 'Process',
    title: "How we'll work.",
    note: 'I reply within [12 hours], and my working day overlaps with US and UK mornings.',
    ctaLabel: "Let's work together",
    ctaHref: '#contact',
  },
  testimonialsSection: { eyebrow: 'Client feedback', title: 'In their *words.*' },
  contact: {
    eyebrow: 'Contact',
    title: "Have footage? Let's make it *count.*",
    description: 'Tell me about your project. I reply within [12 hours].',
    ctaLabel: "Let's work together",
    submitLabel: 'Send project details',
    successMessage: 'Your email app should open with the details filled in. Send it and I\'ll reply soon.',
    projectTypes: ['Short-form video', 'Talking-head video', 'Podcast clips', 'Long-form to short-form', 'Something else'],
  },
  footer: { brandName: 'Mahfuz Alam', tagline: 'Professional video editor' },

  categories: [
    { id: 'talking-head', name: 'Talking Head' },
    { id: 'podcast', name: 'Podcast' },
    { id: 'short-form', name: 'Short-form' },
    { id: 'cinematic', name: 'Cinematic' },
  ],

  // Sample projects so the site isn't empty on first open. Replace or delete them
  // from the dashboard (Projects → "Remove sample projects").
  projects: [
    { id: 'sample-01', sample: true, title: 'Sample · Founder talking-head', category: 'talking-head', duration: '0:09', aspect: '9:16', featured: true, showInHero: true, published: true, video: 'assets/videos/sample-01.mp4', thumbnail: 'assets/images/sample-01.jpg', description: 'Placeholder project. Replace it with your own edit from the dashboard.', goal: 'Placeholder: one line from the client brief.', highlights: ['Hook moved into the first two seconds', 'Clean word-by-word captions'], result: '' },
    { id: 'sample-02', sample: true, title: 'Sample · Business podcast clip', category: 'podcast', duration: '0:08', aspect: '9:16', featured: false, showInHero: true, published: true, video: 'assets/videos/sample-02.mp4', thumbnail: 'assets/images/sample-02.jpg', description: 'Placeholder project.', goal: '', highlights: ['Strongest line pulled to the top'], result: '' },
    { id: 'sample-03', sample: true, title: 'Sample · Cinematic brand story', category: 'cinematic', duration: '0:08', aspect: '9:16', featured: false, showInHero: true, published: true, video: 'assets/videos/sample-03.mp4', thumbnail: 'assets/images/sample-03.jpg', description: 'Placeholder project.', goal: '', highlights: ['Paced to the music'], result: '' },
    { id: 'sample-04', sample: true, title: 'Sample · Coach personal brand', category: 'short-form', duration: '0:08', aspect: '9:16', featured: false, showInHero: false, published: true, video: 'assets/videos/sample-04.mp4', thumbnail: 'assets/images/sample-04.jpg', description: 'Placeholder project.', goal: '', highlights: [], result: '' },
    { id: 'sample-05', sample: true, title: 'Sample · Interview highlight', category: 'podcast', duration: '0:08', aspect: '9:16', featured: false, showInHero: false, published: true, video: 'assets/videos/sample-05.mp4', thumbnail: 'assets/images/sample-05.jpg', description: 'Placeholder project.', goal: '', highlights: [], result: '' },
    { id: 'sample-06', sample: true, title: 'Sample · Founder story', category: 'talking-head', duration: '0:08', aspect: '9:16', featured: false, showInHero: false, published: true, video: 'assets/videos/sample-06.mp4', thumbnail: 'assets/images/sample-06.jpg', description: 'Placeholder project.', goal: '', highlights: [], result: '' },
  ],

  services: [
    { id: 's1', kind: 'service', title: 'Short-form video editing', description: 'Reels, Shorts and TikToks that hook in the first two seconds and hold to the end.', visible: true },
    { id: 's2', kind: 'service', title: 'Talking-head editing', description: "Clean cuts, clear captions and B-roll that keep the focus on what you're saying.", visible: true },
    { id: 's3', kind: 'service', title: 'Podcast editing & clips', description: 'Clean episodes plus the strongest moments cut into share-ready clips.', visible: true },
    { id: 's4', kind: 'service', title: 'Long-form to short-form', description: 'One long recording turned into a month of focused clips.', visible: true },
    { id: 's5', kind: 'included', title: 'Captions & subtitles', description: '', visible: true },
    { id: 's6', kind: 'included', title: 'B-roll integration', description: '', visible: true },
    { id: 's7', kind: 'included', title: 'Motion graphics', description: '', visible: true },
    { id: 's8', kind: 'included', title: 'Retention-focused editing', description: '', visible: true },
  ],

  process: [
    { id: 'p1', title: 'Project discussion', description: 'A quick call or message about your goals, audience, references and deadline.', visible: true },
    { id: 'p2', title: 'Footage & requirements', description: 'You share footage through Google Drive or Dropbox, and I confirm the plan before I cut.', visible: true },
    { id: 'p3', title: 'Editing & creative execution', description: 'I build the story, captions, B-roll and pacing. First cut within [turnaround time].', visible: true },
    { id: 'p4', title: 'Feedback & revisions', description: '[Number] revision rounds based on your notes.', visible: true },
    { id: 'p5', title: 'Final delivery', description: 'Final files exported for every platform you post on.', visible: true },
  ],

  // Real client feedback only. The section stays hidden until one is visible.
  testimonials: [],
}
