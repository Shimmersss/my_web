// The postcard can validate an island save without importing the generator.
export const width = 144
export const height = 96
export const area = width * height
export const item = Object.freeze({
  pine: 1, tree: 2, palm: 3, flowers: 4, house: 5, mill: 6, beacon: 7, sail: 8, trail: 9
})
export const skies = ['晴日', '晚霞', '星夜']
export const tideLimit = 16
export const isBuilding = id => id >= item.house && id <= item.sail
