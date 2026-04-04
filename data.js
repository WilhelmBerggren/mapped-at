// ── Test data ─────────────────────────────────────────────────────
// Activity types (at.mapped.test.activityType records)
export function getActivityTypes() {
  return {
    hiking: { name: 'Hiking', description: 'Walking in natural terrain' },
    running: { name: 'Running', description: 'Running on trails or roads' },
    cycling: { name: 'Cycling', description: 'Riding a bicycle' },
    kayaking: { name: 'Kayaking', description: 'Paddling in water' },
  };
}

// Locations (at.mapped.test.location records)
export function getLocations() {
  return {
    blueRidge: { name: 'Blue Ridge, VA', geo: { type: 'Point', coordinates: [-80.02, 37.17] } },
    alpeHuez: { name: "Alpe d'Huez, FR", geo: { type: 'Point', coordinates: [6.052, 45.073] } },
    torresdelPaine: { name: 'Torres del Paine, Chile', geo: { type: 'Point', coordinates: [-72.95, -51.00] } },
    pugetSound: { name: 'Puget Sound, WA', geo: { type: 'Point', coordinates: [-122.42, 47.65] } },
    shenandoah: { name: 'Shenandoah NP, VA', geo: { type: 'Point', coordinates: [-78.35, 38.53] } },
    dolomites: { name: 'Dolomites, Italy', geo: { type: 'Point', coordinates: [12.31, 46.41] } },
    olympicNP: { name: 'Olympic NP, WA', geo: { type: 'Point', coordinates: [-123.60, 47.80] } },
  };
}

// Trails (at.mapped.test.trail records)
export function getTrails() {
  const activityTypes = getActivityTypes();
  const locations = getLocations();
  return {
    blueRidgeTrail: {
      name: 'Blue Ridge Trail',
      activityType: activityTypes.hiking,
      location: locations.blueRidge,
      geo: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [-80.05, 37.15],
            [-80.04, 37.16],
            [-80.02, 37.17],
            [-80.00, 37.18],
            [-79.99, 37.19],
          ],
        },
      },
    },
    alpeHuezRoute: {
      name: "Alpe d'Huez Route",
      activityType: activityTypes.cycling,
      location: locations.alpeHuez,
      geo: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [6.027, 45.055],
            [6.034, 45.061],
            [6.042, 45.067],
            [6.051, 45.073],
            [6.060, 45.080],
            [6.071, 45.091],
          ],
        },
      },
    },
    pugetSoundRoute: {
      name: 'Puget Sound Route',
      activityType: activityTypes.kayaking,
      location: locations.pugetSound,
      geo: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [-122.45, 47.63],
            [-122.43, 47.64],
            [-122.42, 47.65],
            [-122.41, 47.66],
            [-122.40, 47.67],
          ],
        },
      },
    },
    shenandoahTrail: {
      name: 'Shenandoah Trail',
      activityType: activityTypes.running,
      location: locations.shenandoah,
      geo: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [-78.38, 38.51],
            [-78.36, 38.52],
            [-78.35, 38.53],
            [-78.34, 38.54],
            [-78.32, 38.55],
          ],
        },
      },
    },
    olympicRoute: {
      name: 'Olympic Route',
      activityType: activityTypes.hiking,
      location: locations.olympicNP,
      geo: {
        type: 'Feature',
        geometry: {
          type: 'LineString',
          coordinates: [
            [-123.63, 47.78],
            [-123.61, 47.79],
            [-123.60, 47.80],
            [-123.59, 47.81],
            [-123.57, 47.82],
          ],
        },
      },
    },
  };
}

// Posts (at.mapped.test.post records)
export function getPosts() {
  const activityTypes = getActivityTypes();
  const locations = getLocations();
  const trails = getTrails();

  return [
    {
      id: '1',
      uri: 'at://did:plc:samk/at.mapped.test.post/1',
      cid: 'bafy1',
      author: { name: 'Sam K.', initials: 'SK' },
      title: 'Ridge Trail Summit',
      text: 'Perfect morning on the ridge trail. The fog was rolling in just as I reached the summit.',
      timestamp: new Date(Date.now() - 5 * 3600 * 1000),
      activityType: activityTypes.hiking,
      location: locations.blueRidge,
      trail: trails.blueRidgeTrail,
      stats: { distance: 12.4, duration: 222, elevation: 480 },
    },
    {
      id: '2',
      uri: 'at://did:plc:alexr/at.mapped.test.post/2',
      cid: 'bafy2',
      author: { name: 'Alex R.', initials: 'AR' },
      title: 'Alpe d\'Huez Climb',
      text: null,
      timestamp: new Date(Date.now() - 26 * 3600 * 1000),
      activityType: activityTypes.cycling,
      location: locations.alpeHuez,
      trail: trails.alpeHuezRoute,
      stats: { distance: 62.4, duration: 138, elevation: 820 },
    },
    {
      id: '3',
      uri: 'at://did:plc:maria/at.mapped.test.post/3',
      cid: 'bafy3',
      author: { name: 'Maria L.', initials: 'ML' },
      title: 'Week 2 in Patagonia',
      text: 'Woke up to frost on the tent and an absolutely still lake. The kind of morning that makes you forget what day it is.',
      timestamp: new Date(Date.now() - 3 * 24 * 3600 * 1000),
      activityType: null, // Travel post (no activity type)
      location: locations.torresdelPaine,
      trail: null,
      stats: null,
    },
    {
      id: '4',
      uri: 'at://did:plc:jordanp/at.mapped.test.post/4',
      cid: 'bafy4',
      author: { name: 'Jordan P.', initials: 'JP' },
      title: 'Seal Colony Paddle',
      text: 'Spotted a seal colony on the eastern shore. Paddled for 3 hours without checking my phone once.',
      timestamp: new Date(Date.now() - 2 * 24 * 3600 * 1000),
      activityType: activityTypes.kayaking,
      location: locations.pugetSound,
      trail: trails.pugetSoundRoute,
      stats: { distance: 18.2, duration: 185, elevation: 0 },
    },
    {
      id: '5',
      uri: 'at://did:plc:samk/at.mapped.test.post/5',
      cid: 'bafy5',
      author: { name: 'Sam K.', initials: 'SK' },
      title: 'Shenandoah Run',
      text: null,
      timestamp: new Date(Date.now() - 4 * 24 * 3600 * 1000),
      activityType: activityTypes.running,
      location: locations.shenandoah,
      trail: trails.shenandoahTrail,
      stats: { distance: 9.2, duration: 52, elevation: 320 },
    },
    {
      id: '6',
      uri: 'at://did:plc:alexr/at.mapped.test.post/6',
      cid: 'bafy6',
      author: { name: 'Alex R.', initials: 'AR' },
      title: 'Dolomites Traverse',
      text: 'Three passes in two days. My legs are destroyed but the views were worth every metre of climbing.',
      timestamp: new Date(Date.now() - 7 * 24 * 3600 * 1000),
      activityType: null, // Travel post
      location: locations.dolomites,
      trail: null,
      stats: null,
    },
    {
      id: '7',
      uri: 'at://did:plc:jordanp/at.mapped.test.post/7',
      cid: 'bafy7',
      author: { name: 'Jordan P.', initials: 'JP' },
      title: 'Olympic Ridge Push',
      text: 'Hoh Rainforest to Hurricane Ridge in one push. Absolutely brutal. Would do again.',
      timestamp: new Date(Date.now() - 9 * 24 * 3600 * 1000),
      activityType: activityTypes.hiking,
      location: locations.olympicNP,
      trail: trails.olympicRoute,
      stats: { distance: 28.7, duration: 555, elevation: 1240 },
    },
  ];
}
