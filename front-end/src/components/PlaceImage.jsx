import { useState } from 'react'
import { categoryColors } from './mapPresentation'

// A place's photo. With no photo, or one that fails to load, it shows the
// category's map pin color instead, so cards and pins match.
export default function PlaceImage({ src, categoryId, alt = '', className = '' }) {
  const [failedSrc, setFailedSrc] = useState(null)
  const showPhoto = Boolean(src) && failedSrc !== src
  const color = categoryColors[categoryId] ?? categoryColors.other

  return (
    <span
      className={`grid place-items-center overflow-hidden ${className}`}
      style={showPhoto ? undefined : { backgroundColor: color }}
    >
      {showPhoto ? (
        <img
          className="size-full object-cover"
          src={src}
          alt={alt}
          loading="lazy"
          onError={() => setFailedSrc(src)}
        />
      ) : (
        <span className="text-2xl" aria-hidden="true">📍</span>
      )}
    </span>
  )
}