/**
 * The codes on the home page. To add your own, make one in the studio, save it as
 * public/gallery/<file>.webp (plus a 480px copy in public/gallery/480/) and add a line.
 */
const entries: [file: string, title: string][] = [
  ["01-moonrise-over-still-water", "Moonrise over still water"],
  ["02-half-an-orange", "Half an orange"],
  ["03-red-sun-paper-mountains", "Red sun, paper mountains"],
  ["04-koi-after-rain", "Koi after rain"],
  ["05-cat-on-the-sill", "Cat on the sill"],
  ["06-three-tulips", "Three tulips"],
  ["07-the-last-lighthouse", "The last lighthouse"],
  ["08-ringed-planet", "Ringed planet"],
  ["09-desert-five-o-clock", "Desert, five o’clock"],
  ["10-up-slowly", "Up, slowly"],
  ["11-forest-floor", "Forest floor"],
  ["12-whale-passing-through", "Whale, passing through"],
  ["13-shapes-at-recess", "Shapes at recess"],
  ["14-echo", "Echo"],
  ["15-loose-threads", "Loose threads"],
  ["16-two-rainbows-meet", "Two rainbows meet"],
  ["17-small-boat-big-sky", "Small boat, big sky"],
  ["18-city-still-awake", "City, still awake"],
  ["19-fox-unimpressed", "Fox, unimpressed"],
  ["20-all-eyes", "All eyes"],
  ["21-slow-morning", "Slow morning"],
  ["22-side-a", "Side A"],
  ["23-night-butterfly", "Night butterfly"],
  ["24-contour-lines", "Contour lines"],
];

export type Artwork = { src: string; small: string; title: string };

export const gallery: Artwork[] = entries.map(([file, title]) => ({
  src: `/gallery/${file}.webp`,
  small: `/gallery/480/${file}.webp`,
  title,
}));
