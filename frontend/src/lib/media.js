import { api, unwrap } from '../api'

const MAX_BYTES = 5 * 1024 * 1024
const ALLOWED_TYPES = ['image/jpeg', 'image/jpg', 'image/png', 'image/webp', 'image/avif']

export async function uploadSalonImage({ salonId, resourceType, file, entityId, onProgress }) {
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

  return await new Promise((resolve, reject) => {
    const xhr = new XMLHttpRequest()
    xhr.open('POST', sig.uploadUrl)
    xhr.upload.onprogress = (event) => {
      if (event.lengthComputable) onProgress?.(Math.max(1, Math.round((event.loaded / event.total) * 100)))
    }
    xhr.onload = () => {
      try {
        const uploaded = JSON.parse(xhr.responseText)
        if (xhr.status >= 200 && xhr.status < 300) {
          if (
            typeof uploaded.secure_url !== 'string' ||
            !uploaded.secure_url.startsWith('https://') ||
            typeof uploaded.public_id !== 'string' ||
            !uploaded.public_id
          ) {
            reject(new Error('Cloudinary returned an incomplete upload response'))
            return
          }
          resolve({ url: uploaded.secure_url, publicId: uploaded.public_id })
        } else {
          reject(new Error(uploaded?.error?.message || 'Image upload failed'))
        }
      } catch {
        reject(new Error('Image upload failed'))
      }
    }
    xhr.onerror = () => reject(new Error('Unable to connect to the image uploader'))
    xhr.send(formData)
  })
}
