import { useEffect, useRef, useState } from 'react'
import { ImagePlus, Trash2, UploadCloud } from 'lucide-react'
import { uploadSalonImage } from '../lib/media'

export function ImageUploader({
  salonId,
  resourceType,
  entityId,
  value,
  onChange,
  aspect = 'aspect-video',
  label = 'Upload image',
}) {
  const inputRef = useRef(null)
  const [preview, setPreview] = useState(value || '')
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [uploading, setUploading] = useState(false)

  useEffect(() => setPreview(value || ''), [value])

  const choose = async (file) => {
    if (!file) return
    setError('')
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)) {
      setError('Only JPEG, PNG, WebP, or AVIF images are allowed.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.')
      return
    }
    const localPreview = URL.createObjectURL(file)
    setPreview(localPreview)
    setUploading(true)
    setProgress(8)
    try {
      const uploaded = await uploadSalonImage({ salonId, resourceType, entityId, file, onProgress: setProgress })
      setPreview(uploaded.url)
      onChange?.(uploaded.url, uploaded.publicId)
      setProgress(100)
    } catch (caught) {
      setPreview(value || '')
      setError(caught instanceof Error ? caught.message : 'Image upload failed.')
    } finally {
      setUploading(false)
      URL.revokeObjectURL(localPreview)
    }
  }

  const remove = () => {
    setPreview('')
    setError('')
    onChange?.('', '')
  }

  return (
    <div className="space-y-2">
      {label && <p className="label mb-0">{label}</p>}
      <div
        className={`relative overflow-hidden rounded-xl border border-dashed border-lavender bg-pale ${aspect}`}
        onDragOver={(event) => event.preventDefault()}
        onDrop={(event) => {
          event.preventDefault()
          void choose(event.dataTransfer.files?.[0])
        }}
      >
        {preview ? (
          <img src={preview} alt="" className="h-full w-full object-cover" />
        ) : (
          <button type="button" className="absolute inset-0 grid w-full place-items-center text-center" onClick={() => inputRef.current?.click()}>
            <span>
              <ImagePlus className="mx-auto text-indigo" size={26} />
              <span className="mt-2 block text-xs font-bold text-charcoal">Drop an image or browse</span>
              <span className="mt-1 block text-[11px] text-muted">JPEG, PNG, WebP or AVIF · 5 MB max</span>
            </span>
          </button>
        )}
        {preview && (
          <div className="absolute bottom-2 right-2 flex gap-2">
            <button type="button" className="grid h-9 w-9 place-items-center rounded-lg bg-white/95 text-indigo shadow" title="Replace image" onClick={() => inputRef.current?.click()}>
              <UploadCloud size={16} />
            </button>
            <button type="button" className="grid h-9 w-9 place-items-center rounded-lg bg-white/95 text-error shadow" title="Remove image" onClick={remove}>
              <Trash2 size={16} />
            </button>
          </div>
        )}
        {uploading && (
          <div className="absolute inset-x-0 bottom-0 h-1.5 bg-white/70">
            <div className="h-full bg-indigo transition-all" style={{ width: `${progress}%` }} />
          </div>
        )}
      </div>
      {uploading && <p className="text-xs font-semibold text-indigo">Uploading… {progress}%</p>}
      {error && <p className="text-xs font-semibold text-error">{error}</p>}
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="hidden" onChange={(event) => void choose(event.target.files?.[0])} />
    </div>
  )
}
