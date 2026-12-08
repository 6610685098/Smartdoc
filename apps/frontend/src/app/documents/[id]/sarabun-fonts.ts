import { defineFontResolver, loadFonts } from '@docx-editor.dev/core/editor';
import { sarabunFontFiles, sarabunFontSubstitutions } from '@smartdoc/types';

const fontUrls = sarabunFontFiles.map(({ path, ...face }) => ({
  ...face,
  url: `/fonts/${path}`,
}));

export const sarabunFonts = defineFontResolver(async ({ signal }) => {
  const { sources } = await loadFonts({ signal, sources: fontUrls });

  return {
    sources,
    supportedFamilies: sources.flatMap(({ request }) =>
      request.weight === 400 && request.style === 'normal' ? [request.family] : [],
    ),
    substitutions: sarabunFontSubstitutions,
  };
});
