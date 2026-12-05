// Three looks of the relief model. Colours are RGB arrays for baking, hex strings for materials.
export const STYLES = {
  clay: {
    name: 'Глина', bg: '#0d2d31', fog: '#0d2d31', wall: '#16444a', ground: 0.42,
    lo: [214, 199, 170], hi: [247, 242, 230], dark: [118, 98, 76], contour: [19, 62, 68, 0.13], step: 200,
    dot: '#133E44', dotSize: 4.5, glow: false, beam: '#CAA988', edge: '#f7f2e6', dim: 0.55, sun: 2.4, hemi: 1.1,
  },
  night: {
    name: 'Ніч', bg: '#06171a', fog: '#06171a', wall: '#0b2529', ground: 0.6,
    lo: [26, 62, 66], hi: [104, 148, 142], dark: [4, 16, 18], contour: null, step: 0,
    dot: '#ffc76e', dotSize: 7, glow: true, edge: '#ffd28a', dim: 0.38, beam: '#ffd28a', sun: 1.4, hemi: 0.7,
  },
  topo: {
    name: 'Топо', bg: '#0d2d31', fog: '#0d2d31', wall: '#16444a', ground: 0.42,
    hyps: [[100, [159, 179, 166]], [400, [190, 196, 160]], [800, [202, 169, 136]], [1300, [221, 205, 178]], [1800, [247, 243, 233]]],
    dark: [40, 52, 48], contour: [13, 45, 49, 0.3], step: 100, index: 500,
    dot: '#0d2d31', dotSize: 4.5, glow: false, beam: '#133E44', edge: '#f7f2e6', dim: 0.5, sun: 2.2, hemi: 1.1,
  },
};
