import { describe, it, expect } from 'vitest'
import { mount } from '@vue/test-utils'
import { takesEnter } from '../../__tests__/dom'
import PhotoGallery from './PhotoGallery.vue'

const photos = [
  { id: 1, url: '/front.jpg', caption: 'Front' },
  { id: 2, url: '/back.jpg', caption: '' },
]

const render = () =>
  mount(PhotoGallery, { props: { photos, name: 'Kaladin' }, attachTo: document.body })

describe('PhotoGallery', () => {
  it('shows the first photo and marks its thumbnail pressed', () => {
    const wrapper = render()
    expect(wrapper.get('.photo-gallery__main img').attributes('alt')).toBe('Front')
    const thumbs = wrapper.findAll('.photo-gallery__thumb')
    expect(thumbs.map((thumb) => thumb.attributes('aria-pressed'))).toEqual(['true', 'false'])
    // One without a caption by its number, so no two have the same name
    expect(thumbs.map((thumb) => thumb.get('img').attributes('alt'))).toEqual([
      'Front',
      'Kaladin 2',
    ])
  })

  it('switches to the thumbnail clicked, naming an uncaptioned photo after the miniature', async () => {
    const wrapper = render()
    await wrapper.findAll('.photo-gallery__thumb')[1]?.trigger('click')
    const main = wrapper.get('.photo-gallery__main img')
    expect(main.attributes('src')).toBe('/back.jpg?source=public-web')
    expect(main.attributes('alt')).toBe('Kaladin')
    const captions = wrapper.findAll('.photo-gallery__caption')
    expect(captions.map((caption) => caption.classes('photo-gallery__caption--hidden'))).toEqual([
      true,
      false,
    ])
  })

  it('opens the photo in a dialog', async () => {
    const wrapper = render()
    const photo = wrapper.get('.photo-gallery__main')
    await photo.trigger('click')
    expect(wrapper.get('dialog').element.open).toBe(true)
    // The Enter that closed it opens it no more while it is held
    expect(takesEnter(photo.element, true)).toBe(false)
  })
})
