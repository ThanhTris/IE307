const catalogueImage = /^(https:\/\/(?:cijknqhnmzdsturkzyiz|ijkuoizconywuddokdhh)\.supabase\.co\/storage\/v1\/object\/public\/dish-images\/)(ai-images\/)?([0-9a-f]{8}(?:-[0-9a-f]{4}){3}-[0-9a-f]{12}\.webp)$/i;

/** GM-51 publishes matching full-size and thumbnail objects in the reviewed catalogue buckets. */
export function catalogueDishThumbnail(uri: string): string | undefined {
  const match = catalogueImage.exec(uri);
  if (!match) return undefined;
  const [, bucket, directory, filename] = match;
  return `${bucket}${directory ?? ''}thumbnails/${filename}`;
}
