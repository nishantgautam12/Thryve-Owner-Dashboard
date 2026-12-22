import { api, unwrap } from '../api'

const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif']

export async function uploadSalonImage({ salonId, resourceType, file, entityId }) {
  if (!file) throw new Error('No file selected')
  if (!ALLOWED_TYPES.includes(file.type)) {
    throw new Error('Only JPEG, PNG, WebP, or AVIF images are allowed')
  }
  if (file.size > MAX_BYTES) {
    throw new Error('Image must be 5 MB or smaller')
  }

  const sig = unwrap(
    await api.post(`/salons/${salonId}/media/upload-signature`, {
      resourceType,
      ...(entityId ? { entityId } : {}),
      contentType: file.type,
      fileSizeBytes: file.size,
    }),
  )

  const formData = new FormData()
  formData.append('file', file)
  formData.append('api_key', sig.apiKey)
  formData.append('timestamp', String(sig.timestamp))
  formData.append('signature', sig.signature)
  formData.append('folder', sig.folder)
  formData.append('allowed_formats', sig.allowedFormats.join(','))

  const response = await fetch(sig.uploadUrl, { method: 'POST', body: formData })
  if (!response.ok) {
    const err = await response.json().catch(() => ({}))
    throw new Error(err?.error?.message || 'Image upload failed')
  }
  const uploaded = await response.json()
  return {
    url: uploaded.secure_url,
    publicId: uploaded.public_id,
  }
}
