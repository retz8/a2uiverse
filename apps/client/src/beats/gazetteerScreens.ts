/**
 * Gazetteer's screens as its agent paints them (task-23.4): the tree, and the data model of Kyoto's
 * first eight places to see as the agent's `deterministic` mode answers a question, with its
 * answer to "More places", the next eight written in place. Taken from the agent's own examples at
 * a2uiverse-apps db89de6; plain data, so the browser tests read it too.
 */

/** Gazetteer's tree: the city, the places as rows of photo, name, line and credit, More places, the licence. */
export const GAZETTEER_TREE = [
  {id: 'root', component: 'Stack', gap: 'large', children: ['city', 'places', 'more', 'wikipedia']},
  {id: 'city', component: 'Stack', gap: 'small', children: ['title', 'about']},
  {id: 'title', component: 'Text', variant: 'heading', text: {'@path': '/city/title'}},
  {id: 'about', component: 'Text', variant: 'quiet', text: {'@path': '/city/description'}},
  {id: 'places', component: 'List', children: {path: '/places', componentId: 'place'}},
  {
    id: 'place',
    component: 'Stack',
    direction: 'horizontal',
    align: 'start',
    children: ['photo', 'body'],
  },
  {id: 'photo', component: 'Image', url: {'@path': 'photo'}, description: ''},
  {id: 'body', component: 'Stack', gap: 'small', children: ['name', 'description', 'credit']},
  {id: 'name', component: 'Link', variant: 'name', text: {'@path': 'name'}, url: {'@path': 'page'}},
  {id: 'description', component: 'Text', text: {'@path': 'description'}},
  {
    id: 'credit',
    component: 'Link',
    variant: 'quiet',
    text: {'@path': 'credit'},
    url: {'@path': 'source'},
  },
  {
    id: 'more',
    component: 'Button',
    label: {'@path': '/more'},
    action: {
      event: {
        name: 'more-places',
        context: {
          category: {'@path': '/search/category'},
          latitude: {'@path': '/search/latitude'},
          longitude: {'@path': '/search/longitude'},
          offset: {'@path': '/search/next'},
        },
      },
    },
  },
  {
    id: 'wikipedia',
    component: 'Link',
    variant: 'quiet',
    text: 'Text from Wikipedia, under CC BY-SA 4.0',
    url: 'https://creativecommons.org/licenses/by-sa/4.0/',
  },
];

/** Kyoto: its line, and its first eight places in Wikipedia's order. */
export const GAZETTEER_KYOTO = {
  city: {title: 'Kyoto', description: 'City in the Kansai region of Japan'},
  search: {
    category: 'Tourist attractions in Kyoto',
    latitude: 35.01161,
    longitude: 135.76811,
    next: 8,
  },
  places: [
    {
      name: 'Kyoto University',
      description: 'National university in Kyoto, Japan',
      page: 'https://en.wikipedia.org/wiki/Kyoto_University',
      photo:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/a/a5/Kyoto_University_emblem.svg/250px-Kyoto_University_emblem.svg.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      credit: 'Photo: 京都大学、小川録郎、川崎清、久谷政樹, Public domain',
      source: 'https://commons.wikimedia.org/wiki/File:Kyoto_University_emblem.svg',
    },
    {
      name: 'Fushimi Inari-taisha',
      description: 'Shinto shrine near Kyoto, Japan',
      page: 'https://en.wikipedia.org/wiki/Fushimi_Inari-taisha',
      photo:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0e/Torii_path_with_lantern_at_Fushimi_Inari_Taisha_Shrine%2C_Kyoto%2C_Japan.jpg/250px-Torii_path_with_lantern_at_Fushimi_Inari_Taisha_Shrine%2C_Kyoto%2C_Japan.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      credit: 'Photo: Basile Morin, CC BY-SA 4.0',
      source:
        'https://commons.wikimedia.org/wiki/File:Torii_path_with_lantern_at_Fushimi_Inari_Taisha_Shrine,_Kyoto,_Japan.jpg',
    },
    {
      name: 'Yasaka Shrine',
      description: 'Shinto shrine in Gion District, Kyoto, Japan',
      page: 'https://en.wikipedia.org/wiki/Yasaka_Shrine',
      photo:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/9/96/Yasaka_jinja.jpg/250px-Yasaka_jinja.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      credit: 'Photo on Wikimedia Commons, CC BY-SA 3.0',
      source: 'https://commons.wikimedia.org/wiki/File:Yasaka_jinja.jpg',
    },
    {
      name: 'Doshisha University',
      description: 'Private university in Kyoto, Japan',
      page: 'https://en.wikipedia.org/wiki/Doshisha_University',
      photo:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3f/170128_Doshisha_University_Imadegawa_Campus_Kyoto_Japan08s3.jpg/250px-170128_Doshisha_University_Imadegawa_Campus_Kyoto_Japan08s3.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      credit: 'Photo: 663highland, CC BY-SA 4.0',
      source:
        'https://commons.wikimedia.org/wiki/File:170128_Doshisha_University_Imadegawa_Campus_Kyoto_Japan08s3.jpg',
    },
    {
      name: 'Ritsumeikan University',
      description: 'Private university in Kyoto, Japan',
      page: 'https://en.wikipedia.org/wiki/Ritsumeikan_University',
      photo: '',
      credit: '',
      source: '',
    },
    {
      name: 'Kiyomizu-dera',
      description: 'Buddhist temple in Kyoto, Japan',
      page: 'https://en.wikipedia.org/wiki/Kiyomizu-dera',
      photo:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/3/3c/Kiyomizu.jpg/250px-Kiyomizu.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      credit: 'Photo: Jordy Meow, CC BY-SA 3.0',
      source: 'https://commons.wikimedia.org/wiki/File:Kiyomizu.jpg',
    },
    {
      name: 'Kinkaku-ji',
      description: 'Zen Buddhist temple in Kyoto, Japan',
      page: 'https://en.wikipedia.org/wiki/Kinkaku-ji',
      photo:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/0/0f/Golden_Pavilion_Kinkaku-ji_water_mirror_2024.jpg/250px-Golden_Pavilion_Kinkaku-ji_water_mirror_2024.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      credit: 'Photo: Nacaru, CC BY-SA 4.0',
      source:
        'https://commons.wikimedia.org/wiki/File:Golden_Pavilion_Kinkaku-ji_water_mirror_2024.jpg',
    },
    {
      name: 'Nijō Castle',
      description: 'Castle in Kyoto, Japan',
      page: 'https://en.wikipedia.org/wiki/Nij%C5%8D_Castle',
      photo:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/d/dd/NinomaruPalace.jpg/250px-NinomaruPalace.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      credit: 'Photo on Wikimedia Commons, Public domain',
      source: 'https://commons.wikimedia.org/wiki/File:NinomaruPalace.jpg',
    },
  ],
  more: 'More places',
};

/** The agent's answer to More places on Kyoto's screen: each path it writes, in order. */
export const GAZETTEER_MORE = [
  {
    path: '/places/8',
    value: {
      name: 'Heian Palace',
      description: 'Original imperial palace of Heian-kyō, the capital of Japan',
      page: 'https://en.wikipedia.org/wiki/Heian_Palace',
      photo:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/6/63/Heiankyo_palace_location.png/250px-Heiankyo_palace_location.png?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      credit: 'Photo: Stca74 at English Wikipedia, Public domain',
      source: 'https://commons.wikimedia.org/wiki/File:Heiankyo_palace_location.png',
    },
  },
  {
    path: '/places/9',
    value: {
      name: 'Kyoto Imperial Palace',
      description: 'Former ruling palace of the Emperor of Japan',
      page: 'https://en.wikipedia.org/wiki/Kyoto_Imperial_Palace',
      photo:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1c/%E7%BE%8E%E3%81%97%E3%81%8D%E4%BA%AC%E9%83%BD%E5%BE%A1%E6%89%80.jpg/250px-%E7%BE%8E%E3%81%97%E3%81%8D%E4%BA%AC%E9%83%BD%E5%BE%A1%E6%89%80.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      credit: 'Photo: 加茂川の民, CC0',
      source:
        'https://commons.wikimedia.org/wiki/File:%E7%BE%8E%E3%81%97%E3%81%8D%E4%BA%AC%E9%83%BD%E5%BE%A1%E6%89%80.jpg',
    },
  },
  {
    path: '/places/10',
    value: {
      name: 'Myōshin-ji',
      description: 'Buddhist temple in Kyoto, Japan',
      page: 'https://en.wikipedia.org/wiki/My%C5%8Dshin-ji',
      photo:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/7e/Myoshinji-M9707.jpg/250px-Myoshinji-M9707.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      credit: 'Photo: Fg2, Public domain',
      source: 'https://commons.wikimedia.org/wiki/File:Myoshinji-M9707.jpg',
    },
  },
  {
    path: '/places/11',
    value: {
      name: 'Tōfuku-ji',
      description: 'Buddhist temple in Kyoto, Japan',
      page: 'https://en.wikipedia.org/wiki/T%C5%8Dfuku-ji',
      photo:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/7/76/TofukujiHondo.jpg/250px-TofukujiHondo.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      credit: 'Photo: PlusMinus, CC BY-SA 3.0',
      source: 'https://commons.wikimedia.org/wiki/File:TofukujiHondo.jpg',
    },
  },
  {
    path: '/places/12',
    value: {
      name: 'Tō-ji',
      description: 'Shingon Buddhist temple in Kyoto, Japan',
      page: 'https://en.wikipedia.org/wiki/T%C5%8D-ji',
      photo:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1f/Toji_2015.JPG/250px-Toji_2015.JPG?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      credit: 'Photo: Kakidai, CC BY-SA 4.0',
      source: 'https://commons.wikimedia.org/wiki/File:Toji_2015.JPG',
    },
  },
  {
    path: '/places/13',
    value: {
      name: 'Ryōan-ji',
      description: 'Zen temple in Kyoto, Japan',
      page: 'https://en.wikipedia.org/wiki/Ry%C5%8Dan-ji',
      photo:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/5/5c/Kare-sansui_zen_garden%2C_Ry%C5%8Dan-ji%2C_Kyoto_20190416_1.jpg/250px-Kare-sansui_zen_garden%2C_Ry%C5%8Dan-ji%2C_Kyoto_20190416_1.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      credit: 'Photo: DXR, CC BY-SA 4.0',
      source:
        'https://commons.wikimedia.org/wiki/File:Kare-sansui_zen_garden,_Ry%C5%8Dan-ji,_Kyoto_20190416_1.jpg',
    },
  },
  {
    path: '/places/14',
    value: {
      name: 'Kyoto Sangyo University',
      description: 'Higher education institution in Kyoto Prefecture, Japan',
      page: 'https://en.wikipedia.org/wiki/Kyoto_Sangyo_University',
      photo:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/c/cb/KYOTO_SANGYO_UNIV.jpg/250px-KYOTO_SANGYO_UNIV.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      credit: 'Photo: Huffman at Japanese Wikipedia, CC BY-SA 3.0',
      source: 'https://commons.wikimedia.org/wiki/File:KYOTO_SANGYO_UNIV.jpg',
    },
  },
  {
    path: '/places/15',
    value: {
      name: 'Ryukoku University',
      description: 'Private university in Kyoto, Japan',
      page: 'https://en.wikipedia.org/wiki/Ryukoku_University',
      photo:
        'https://thumb.wikimedia.org/wikipedia/commons/thumb/1/1a/170128_Ryukoku_University_Omiya_Campus_Kyoto_Japan01s3.jpg/250px-170128_Ryukoku_University_Omiya_Campus_Kyoto_Japan01s3.jpg?utm_source=en.wikipedia.org&utm_campaign=api&utm_content=thumbnail',
      credit: 'Photo: 663highland, CC BY-SA 4.0',
      source:
        'https://commons.wikimedia.org/wiki/File:170128_Ryukoku_University_Omiya_Campus_Kyoto_Japan01s3.jpg',
    },
  },
  {path: '/search/next', value: -1},
  {path: '/more', value: ''},
];
