export async function uploadImageToCloudinary(file: File): Promise<string> {
  console.log('[Cloudinary] uploading...');

  const formData = new FormData();
  formData.append("file", file);
  formData.append("upload_preset", "lumiapp_unsigned");

  const res = await fetch(
    "https://api.cloudinary.com/v1_1/dn4ud2b0n/image/upload",
    {
      method: "POST",
      body: formData,
    }
  );

  if (!res.ok) {
    console.error('[Cloudinary] upload failed');
    throw new Error("Upload failed");
  }

  const data = await res.json();

  console.log('[Cloudinary] url:', data.secure_url);

  return data.secure_url;
}

