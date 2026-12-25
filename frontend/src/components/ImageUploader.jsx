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
  const [previewSelection, setPreviewSelection] = useState(null)
  const [progress, setProgress] = useState(0)
  const [error, setError] = useState('')
  const [success, setSuccess] = useState('')
  const [uploading, setUploading] = useState(false)
  const previewUrl = useRef(null)
  const preview = previewSelection?.value === value ? previewSelection.url : value || ''

  useEffect(() => {
    if (previewUrl.current && previewSelection?.value !== value) {
      URL.revokeObjectURL(previewUrl.current)
      previewUrl.current = null
    }
  }, [previewSelection, value])

  useEffect(() => () => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
  }, [])

  const choose = async (file) => {
    if (!file) return
    setError('')
    setSuccess('')
    if (!['image/jpeg', 'image/png', 'image/webp', 'image/avif'].includes(file.type)) {
      setError('Only JPEG, PNG, WebP, or AVIF images are allowed.')
      return
    }
    if (file.size > 5 * 1024 * 1024) {
      setError('Image must be 5 MB or smaller.')
      return
    }
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
    const localPreview = URL.createObjectURL(file)
    previewUrl.current = localPreview
    setPreviewSelection({ value, url: localPreview })
    setUploading(true)
    setProgress(8)
    try {
      const uploaded = await uploadSalonImage({ salonId, resourceType, entityId, file, onProgress: setProgress })
      setPreviewSelection({ value: uploaded.url, url: uploaded.url })
      onChange?.(uploaded.url, uploaded.publicId)
      setProgress(100)
      setSuccess('Image uploaded. Save changes to apply it.')
    } catch (caught) {
      setPreviewSelection(null)
      setError(caught instanceof Error ? caught.message : 'Image upload failed.')
    } finally {
      setUploading(false)
      URL.revokeObjectURL(localPreview)
      if (previewUrl.current === localPreview) previewUrl.current = null
    }
  }

  const remove = () => {
    if (previewUrl.current) URL.revokeObjectURL(previewUrl.current)
    previewUrl.current = null
    setPreviewSelection({ value, url: '' })
    setError('')
    setSuccess('')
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
      {success && <p className="text-xs font-semibold text-green-700" role="status">{success}</p>}
      <input ref={inputRef} type="file" accept="image/jpeg,image/png,image/webp,image/avif" className="hidden" onChange={(event) => { const file = event.target.files?.[0]; event.target.value = ''; void choose(file) }} />
    </div>
  )
}
