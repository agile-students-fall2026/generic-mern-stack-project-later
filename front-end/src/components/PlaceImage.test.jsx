import { afterEach, expect, it } from 'vitest'
import { cleanup, fireEvent, render } from '@testing-library/react'
import PlaceImage from './PlaceImage.jsx'

afterEach(cleanup)

it('shows the photo when there is one', () => {
  const { container } = render(<PlaceImage src="https://example.com/a.jpg" categoryId="food" />)
  expect(container.querySelector('img').getAttribute('src')).toBe('https://example.com/a.jpg')
})

it('shows the category color when there is no photo', () => {
  const { container } = render(<PlaceImage categoryId="food" />)
  expect(container.querySelector('img')).toBeNull()
  expect(container.firstChild.style.backgroundColor).not.toBe('')
})

it('falls back to the category color when the photo fails to load', () => {
  const { container } = render(<PlaceImage src="https://example.com/broken.jpg" categoryId="food" />)
  fireEvent.error(container.querySelector('img'))
  expect(container.querySelector('img')).toBeNull()
  expect(container.firstChild.style.backgroundColor).not.toBe('')
})