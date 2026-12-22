import type { Profile } from '../types/api'

// What every row of the API carries
export const stamp = { createdAt: '', updatedAt: '' }

export const ada: Profile = {
  id: 1,
  name: 'Ada Lovelace',
  title: 'Engineer',
  bio: 'Writes programs.',
  specialty: 'Analytical engines',
  interests: '',
  email: 'ada@example.com',
  location: 'London',
  github: 'https://github.com/ada',
  ...stamp,
}
