import { analyse } from './search.js'

self.onmessage = ({ data }) => {
  self.postMessage(analyse(data.fen, data.level))
}
