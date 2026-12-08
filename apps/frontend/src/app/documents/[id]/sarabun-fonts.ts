import { defineFontResolver, loadFonts } from '@docx-editor.dev/core/editor';

const psk = 'TH Sarabun PSK';
const families = {
  'TH SarabunIT๙': 'th-sarabun-it9',
  [psk]: 'th-sarabun-psk',
  'TH Sarabun New': 'th-sarabun-new',
};

const faces = [
  { file: 'regular.ttf', weight: 400, style: 'normal' },
  { file: 'bold.ttf', weight: 700, style: 'normal' },
  { file: 'italic.ttf', weight: 400, style: 'italic' },
  { file: 'bold-italic.ttf', weight: 700, style: 'italic' },
] as const;

const fontUrls = Object.entries(families).flatMap(([family, folder]) =>
  faces.map(({ file, weight, style }) => ({
    family,
    weight,
    style,
    url: `/fonts/${folder}/${file}`,
  })),
);

export const sarabunFonts = defineFontResolver(async ({ signal }) => {
  const { sources } = await loadFonts({ signal, sources: fontUrls });

  return {
    sources,
    supportedFamilies: Object.keys(families).filter((family) =>
      sources.some(({ request }) => request.family === family && request.weight === 400 && request.style === 'normal'),
    ),
    // Legacy Word files can use the unspaced family name from the original PSK font.
    substitutions: faces.map(({ weight, style }) => ({
      from: { family: 'TH SarabunPSK', weight, style },
      to: { family: psk, weight, style },
    })),
  };
});
