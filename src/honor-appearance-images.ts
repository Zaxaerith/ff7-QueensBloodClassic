import assets from '../shared/honor-appearance-assets.json' with {type: 'json'};

async function decodeImage(url: string) {
  const image = new Image();
  image.src = url;
  await image.decode();
  return {width: image.naturalWidth, height: image.naturalHeight};
}

/** Each decoded image enables its own override in the game and the Hall dialog. */
export async function loadHonorAppearanceImages(
  page: Pick<Document, 'baseURI' | 'documentElement'>,
  decode = decodeImage,
) {
  await Promise.allSettled(Object.entries(assets.images).map(async ([category, asset]) => {
    const url = new URL(assets.route + asset.file, page.baseURI).href;
    const {width, height} = await decode(url);
    if (width !== asset.width || height !== asset.height) return;
    page.documentElement.style.setProperty('--honor-png-' + category, `url("${url}")`);
    page.documentElement.setAttribute('data-honor-png-' + category, '');
  }));
}
