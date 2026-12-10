/**
 * Redletter's screens as its agent paints them (task-23.3): the tree, and the data model of Japan's
 * public holidays from 29 April to 5 May 2027 as the agent's `deterministic` mode answers a
 * question, with its answer to Germany chosen over the same days. Taken from the agent's own code
 * at a2uiverse-apps 00aa284; plain data, so the browser tests read it too.
 */

/** Redletter's tree: the heading with the select of countries, the days, the year behind a disclosure. */
export const REDLETTER_TREE = [
  {id: 'root', component: 'Stack', children: ['heading', 'days', 'none', 'year']},
  {
    id: 'heading',
    component: 'Stack',
    direction: 'horizontal',
    align: 'end',
    children: ['country', 'period'],
  },
  {
    id: 'country',
    component: 'Select',
    label: 'Country',
    value: {'@path': '/choice'},
    options: {'@path': '/countries'},
    action: {
      event: {
        name: 'choose-country',
        context: {
          country: {'@path': '/choice'},
          start: {'@path': '/period/start'},
          end: {'@path': '/period/end'},
        },
      },
    },
  },
  {id: 'period', component: 'Text', variant: 'heading', text: {'@path': '/period/label'}},
  {id: 'days', component: 'List', children: {path: '/days', componentId: 'day'}},
  {
    id: 'day',
    component: 'Item',
    mark: {'@call': 'formatDate', args: {value: {'@path': 'date'}, format: 'E d MMM'}},
    title: {'@path': 'name'},
    note: {'@path': 'note'},
  },
  {id: 'none', component: 'Text', text: {'@path': '/none'}},
  {
    id: 'year',
    component: 'Disclosure',
    summary: {
      '@call': 'formatString',
      args: {value: '${/year/count} public holidays in ${/year/year}'},
    },
    children: ['year_days'],
  },
  {id: 'year_days', component: 'List', children: {path: '/year/days', componentId: 'year_day'}},
  {
    id: 'year_day',
    component: 'Item',
    mark: {'@call': 'formatDate', args: {value: {'@path': 'date'}, format: 'E d MMM'}},
    title: {'@path': 'name'},
    note: {'@path': 'note'},
  },
];

/** Japan, 29 April to 5 May 2027: four rows, and the year's sixteen behind the disclosure. */
export const REDLETTER_JAPAN = {
  choice: 'JP',
  countries: [
    {value: 'DE', label: 'Germany'},
    {value: 'JP', label: 'Japan'},
    {value: 'US', label: 'United States'},
  ],
  period: {start: '2027-04-29', end: '2027-05-05', label: '29 April to 5 May 2027'},
  days: [
    {date: '2027-04-29', name: 'Shōwa Day', note: ''},
    {date: '2027-05-03', name: 'Constitution Memorial Day', note: ''},
    {date: '2027-05-04', name: 'Greenery Day', note: ''},
    {date: '2027-05-05', name: "Children's Day", note: ''},
  ],
  none: '',
  year: {
    year: 2027,
    count: 16,
    days: [
      {date: '2027-01-01', name: "New Year's Day", note: ''},
      {date: '2027-01-11', name: 'Coming of Age Day', note: ''},
      {date: '2027-02-11', name: 'Foundation Day', note: ''},
      {date: '2027-02-23', name: "The Emperor's Birthday", note: ''},
      {date: '2027-03-21', name: 'Vernal Equinox Day', note: ''},
      {date: '2027-04-29', name: 'Shōwa Day', note: ''},
      {date: '2027-05-03', name: 'Constitution Memorial Day', note: ''},
      {date: '2027-05-04', name: 'Greenery Day', note: ''},
      {date: '2027-05-05', name: "Children's Day", note: ''},
      {date: '2027-07-19', name: 'Marine Day', note: ''},
      {date: '2027-08-11', name: 'Mountain Day', note: ''},
      {date: '2027-09-20', name: 'Respect for the Aged Day', note: ''},
      {date: '2027-09-23', name: 'Autumnal Equinox Day', note: ''},
      {date: '2027-10-11', name: 'Sports Day', note: ''},
      {date: '2027-11-03', name: 'Culture Day', note: ''},
      {date: '2027-11-23', name: 'Labour Thanksgiving Day', note: ''},
    ],
  },
};

/** The agent's answer to Germany chosen over the same days, each path written in place. */
export const REDLETTER_GERMANY = {
  choice: 'DE',
  days: [{date: '2027-05-01', name: 'Labour Day', note: ''}],
  none: '',
  year: {
    year: 2027,
    count: 19,
    days: [
      {date: '2027-01-01', name: "New Year's Day", note: ''},
      {date: '2027-01-06', name: 'Epiphany', note: 'In some regions only: DE-BW, DE-BY, DE-ST'},
      {
        date: '2027-03-08',
        name: "International Women's Day",
        note: 'In some regions only: DE-BE, DE-MV',
      },
      {date: '2027-03-26', name: 'Good Friday', note: ''},
      {date: '2027-03-28', name: 'Easter Sunday', note: 'In some regions only: DE-BB'},
      {date: '2027-03-29', name: 'Easter Monday', note: ''},
      {date: '2027-05-01', name: 'Labour Day', note: ''},
      {date: '2027-05-06', name: 'Ascension Day', note: ''},
      {date: '2027-05-16', name: 'Pentecost', note: 'In some regions only: DE-BB'},
      {date: '2027-05-17', name: 'Whit Monday', note: ''},
      {
        date: '2027-05-27',
        name: 'Corpus Christi',
        note: 'In some regions only: DE-BW, DE-BY, DE-HE, DE-NW, DE-RP, DE-SL',
      },
      {date: '2027-08-15', name: 'Assumption Day', note: 'In some regions only: DE-SL'},
      {date: '2027-09-20', name: "World Children's Day", note: 'In some regions only: DE-TH'},
      {date: '2027-10-03', name: 'German Unity Day', note: ''},
      {
        date: '2027-10-31',
        name: 'Reformation Day',
        note: 'In some regions only: DE-BB, DE-MV, DE-SN, DE-ST, DE-TH, DE-HB, DE-HH, DE-NI, DE-SH',
      },
      {
        date: '2027-11-01',
        name: "All Saints' Day",
        note: 'In some regions only: DE-BW, DE-BY, DE-NW, DE-RP, DE-SL',
      },
      {date: '2027-11-17', name: 'Repentance and Prayer Day', note: 'In some regions only: DE-SN'},
      {date: '2027-12-25', name: 'Christmas Day', note: ''},
      {date: '2027-12-26', name: "St. Stephen's Day", note: ''},
    ],
  },
};
