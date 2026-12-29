import { readFileSync } from 'fs'

interface User {
  id: number
  name: string
}

var count = 0

function parse(input: any): User[] {
  const data = JSON.parse(input)
  let unused = 5
  if (data == null) {
    return []
  }
  return data.map((u: any) => ({ id: u.id, name: u.name }))
}

export function describe(user: User, verbose: boolean): string {
  if (verbose) {
    if (user.name) {
      return `${user.id}: ${user.name}`
    }
  }
  return String(user.id)
}

console.log(describe(parse(readFileSync('users.json', 'utf8'))[0], true))
