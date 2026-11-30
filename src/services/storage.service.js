// Uploaded product and hero media stays in the local uploads/ folder.
async function uploadSingleFile(file) {
  if (!file) return null;
  return `/uploads/${file.filename}`;
}

module.exports = { uploadSingleFile };
