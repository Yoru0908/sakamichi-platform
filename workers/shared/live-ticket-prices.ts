// Tax-inclusive standard admission for one person, excluding fees and upgrades.
// Only add exact attendance IDs from the public schedule with an official on-site price.
// A date may contain more than one performance. One attendance mark still estimates one ticket.
export const ticketPrices: [yen: number, url: string, ids: string[]][] = [
  // 「5th YEAR ANNIVERSARY LIVE」
  [12000, 'https://sakurazaka46.com/s/s46/news/detail/E00585', [
    '10963_11:2026-04-11', '10963_12:2026-04-12',
  ]],
  // 櫻坂46「14th Single BACKS LIVE!!」「武元唯衣 卒業セレモニー」
  [9800, 'https://sakurazaka46.com/s/s46/page/backslive_14th', [
    '11414_12:2026-05-12', '11414_13:2026-05-13',
  ]],
  // 櫻坂46「四期生LIVE」
  [9800, 'https://sakurazaka46.com/s/s46/news/detail/E00633', [
    '11413_02:2026-06-02', '11413_03:2026-06-03',
  ]],
  // 「Sakurazaka46 ARENA TOUR 2026 -What’s lonesome?-」
  [11000, 'https://sakurazaka46.com/s/s46/page/nationaltour2026', [
    '11566_23:2026-07-23', '11566_24:2026-07-24', '11566_28:2026-07-28', '11566_29:2026-07-29',
    '11567_08:2026-08-08', '11567_09:2026-08-09', '11567_15:2026-08-15', '11567_16:2026-08-16',
    '11567_22:2026-08-22', '11567_23:2026-08-23', '11567_29:2026-08-29', '11567_30:2026-08-30',
  ]],
  // 「15th Single BACKS LIVE!!」
  [9800, 'https://sakurazaka46.com/s/s46/page/backslive_15th', [
    '11765_29:2026-09-29', '11766_30:2026-09-30',
  ]],
  // 「6th YEAR ANNIVERSARY LIVE」
  [12000, 'https://sakurazaka46.com/s/s46/ticket/detail/6thYearAnniv', [
    '11565_14:2026-11-14', '12075_15:2026-11-15',
  ]],
  // 「16th Single BACKS LIVE!!」
  [9800, 'https://sakurazaka46.com/s/s46/page/backslive_16th', [
    '12269_15:2026-12-15', '12269_16:2026-12-16',
  ]],
  // 「松田好花 卒業セレモニー」
  [9800, 'https://www.hinatazaka46.com/s/official/page/km_graduation_ceremony', [
    'h_11101:2026-01-29',
  ]],
  // ｢7回目のひな誕祭」
  [12000, 'https://www.hinatazaka46.com/s/official/page/7th-anniversary', [
    'h_11530:2026-04-04', 'h_11530:2026-04-05',
  ]],
  // 「17th Single ひなた坂46 LIVE」
  [9800, 'https://www.hinatazaka46.com/s/official/page/17thSG_hiraganalive', [
    'h_11735:2026-06-16', 'h_11735:2026-06-17',
  ]],
  // 日向坂46「五期生 LIVE」
  [9800, 'https://www.hinatazaka46.com/s/official/ticket/detail/T00104', [
    'h_11686:2026-07-15', 'h_11686:2026-07-16',
  ]],
  // 日向坂46「三期生LIVE」
  [9800, 'https://www.hinatazaka46.com/s/official/news/detail/E00828', [
    'h_11687:2026-08-05', 'h_11687:2026-08-06', 'h_11687:2026-08-15', 'h_11687:2026-08-16',
    'h_11687:2026-08-17', 'h_11687:2026-08-18', 'h_11687:2026-08-23',
  ]],
  // 「18th Single ひなた坂46 LIVE」
  [9800, 'https://www.hinatazaka46.com/s/official/page/18thSG_hiraganalive', [
    'h_12226:2026-10-06', 'h_12226:2026-10-07',
  ]],
  // 「ひなくり2026」
  [11000, 'https://www.hinatazaka46.com/s/official/page/hinachri2026', [
    'h_12341:2026-11-21', 'h_12341:2026-11-22', 'h_12341:2026-11-23', 'h_12342:2026-12-09',
    'h_12342:2026-12-10', 'h_12342:2026-12-11', 'h_12342:2026-12-22', 'h_12342:2026-12-23',
    'h_12342:2026-12-24',
  ]],
  // 「41stSGアンダーライブ」
  [9800, 'https://www.nogizaka46.com/s/n46/news/detail/101770', [
    'n_106691:2026-03-17', 'n_106691:2026-03-18', 'n_106691:2026-03-19',
  ]],
  // 「14th YEAR BIRTHDAY LIVE DAY1」
  [12000, 'https://www.nogizaka46.com/s/n46/news/detail/101762', [
    'n_106700:2026-05-19', 'n_106990:2026-05-20', 'n_106991:2026-05-21',
  ]],
  // 「真夏の全国ツアー2026 福井公演」
  [11000, 'https://www.nogizaka46.com/s/n46/news/detail/101972', [
    'n_106701:2026-06-13', 'n_106701:2026-06-14', 'n_106702:2026-06-24', 'n_106702:2026-06-25',
    'n_106703:2026-07-04', 'n_106703:2026-07-05',
  ]],
  // 「真夏の全国ツアー2026 広島公演」
  [11000, 'https://www.nogizaka46.com/s/n46/news/detail/102021', [
    'n_106704:2026-07-11', 'n_106704:2026-07-12', 'n_106705:2026-07-15', 'n_106705:2026-07-16',
  ]],
  // 「真夏の全国ツアー2026 宮城公演」
  [11000, 'https://www.nogizaka46.com/s/n46/news/detail/102075', [
    'n_106706:2026-07-25', 'n_106706:2026-07-26', 'n_106707:2026-08-08', 'n_106707:2026-08-09',
  ]],
  // 「真夏の全国ツアー2026 東京公演」
  [12000, 'https://www.nogizaka46.com/s/n46/news/detail/102130', [
    'n_106708:2026-08-20', 'n_106708:2026-08-21', 'n_106708:2026-08-22', 'n_106708:2026-08-23',
  ]],
  // 「42ndSGアンダーライブ」
  [9800, 'https://www.nogizaka46.com/s/n46/news/detail/102236', [
    'n_107442:2026-09-29', 'n_107442:2026-09-30',
  ]],
  // 「6期生全国ツアー2026 神奈川公演」
  [8800, 'https://www.nogizaka46.com/s/n46/news/detail/102284', [
    'n_107626:2026-10-26', 'n_107626:2026-10-27', 'n_107627:2026-11-10', 'n_107627:2026-11-11',
    'n_107628:2026-11-17', 'n_107628:2026-11-18', 'n_107629:2026-11-24', 'n_107629:2026-11-25',
    'n_107630:2026-12-01', 'n_107630:2026-12-02',
  ]],
  // 「43rdSGアンダーライブ」
  [9800, 'https://www.nogizaka46.com/s/n46/news/detail/102464', [
    'n_107665:2026-12-17', 'n_107665:2026-12-18',
  ]],
  // 「11th Single BACKS LIVE!!」
  [9800, 'https://sakurazaka46.com/s/s46/page/backslive_11th', [
    '9859_06:2025-03-06', '9859_07:2025-03-07',
  ]],
  // 櫻坂46 「5th TOUR 2025 “Addiction”」
  [9800, 'https://sakurazaka46.com/s/s46/news/detail/E00492', [
    '9807_26:2025-04-26', '9807_27:2025-04-27', '9819_02:2025-05-02', '9819_03:2025-05-03',
    '9819_17:2025-05-17', '9819_18:2025-05-18',
  ]],
  // 櫻坂46 四期生「First Showcase」
  [4600, 'https://sakurazaka46.com/s/s46/ticket/detail/4th_firstshowcase_fc', [
    '10198_12:2025-06-12',
  ]],
  // 「12th Single BACKS LIVE!!」
  [9800, 'https://sakurazaka46.com/s/s46/page/backslive_12th', [
    '10310_09:2025-07-09', '10310_10:2025-07-10',
  ]],
  // 櫻坂46 「5th TOUR 2025 “Addiction”」
  [12000, 'https://sakurazaka46.com/s/s46/news/detail/E00523', [
    '9820_24:2025-07-24', '9820_25:2025-07-25', '9820_26:2025-07-26', '9821_23:2025-08-23',
    '9821_24:2025-08-24',
  ]],
  // 櫻坂46 四期生「新参者 二〇二五 LIVE at THEATER MILANO-Za」
  [9800, 'https://sakurazaka46.com/s/s46/ticket/detail/shinzanmono_4th_fcg', [
    '10839_14:2025-11-14', '10839_20:2025-11-20', '10839_22:2025-11-22', '10839_23:2025-11-23',
    '10839_27:2025-11-27', '10839_28:2025-11-28', '10839_29:2025-11-29',
  ]],
  // 「13th Single BACKS LIVE!!」
  [9800, 'https://sakurazaka46.com/s/s46/page/backslive_13th', [
    '10897_09:2025-12-09', '10897_10:2025-12-10',
  ]],
  // 「6回目のひな誕祭」
  [12000, 'https://www.hinatazaka46.com/s/official/ticket/detail/T00079', [
    'h_9810:2025-04-05', 'h_9810:2025-04-06',
  ]],
  // 「13th Single ひなた坂46 LIVE」
  [9800, 'https://www.hinatazaka46.com/s/official/news/detail/E00685', [
    'h_10029:2025-04-30', 'h_10029:2025-05-01',
  ]],
  // 日向坂46 ARENA TOUR 2025「MONSTER GROOVE」（宮城）
  [11000, 'https://www.hinatazaka46.com/s/official/page/tour2025', [
    'h_10418:2025-09-20', 'h_10418:2025-09-21', 'h_10419:2025-09-27', 'h_10419:2025-09-28',
    'h_10420:2025-10-01', 'h_10420:2025-10-02', 'h_10421:2025-10-13', 'h_10421:2025-10-14',
    'h_10422:2025-10-22', 'h_10422:2025-10-23', 'h_10417:2025-11-19', 'h_10417:2025-11-20',
    'h_10417:2025-11-21',
  ]],
  // 日向坂46 五期生「新参者 二〇二五 LIVE at THEATER MILANO-Za」
  [9800, 'https://www.hinatazaka46.com/s/official/page/shinzanmono2025', [
    'h_11004:2025-11-11', 'h_11004:2025-11-12', 'h_11004:2025-11-15', 'h_11004:2025-11-16',
    'h_11004:2025-11-24', 'h_11004:2025-11-25', 'h_11004:2025-11-26',
  ]],
  // 「乃木坂46 13th YEAR BIRTHDAY LIVE」
  [12000, 'https://www.nogizaka46.com/s/n46/news/detail/101019', [
    'n_105052:2025-05-17', 'n_105052:2025-05-18',
  ]],
  // 「真夏の全国ツアー2025 北海道公演」
  [11000, 'https://www.nogizaka46.com/s/n46/news/detail/101101', [
    'n_105849:2025-07-05', 'n_105849:2025-07-06', 'n_105850:2025-07-12', 'n_105850:2025-07-13',
    'n_105851:2025-07-16', 'n_105851:2025-07-17', 'n_105852:2025-08-02', 'n_105852:2025-08-03',
    'n_105853:2025-08-09', 'n_105853:2025-08-10', 'n_105854:2025-08-16', 'n_105854:2025-08-17',
  ]],
  // 「真夏の全国ツアー2025 東京公演」
  [12000, 'https://www.nogizaka46.com/s/n46/news/detail/101101', [
    'n_105855:2025-09-04', 'n_105855:2025-09-05', 'n_105855:2025-09-06', 'n_105855:2025-09-07',
  ]],
  // 「新参者 二〇二五 LIVE at THEATER MILANO-Za」
  [9800, 'https://www.nogizaka46.com/s/n46/page/shinzanmono2025', [
    'n_106132:2025-11-08', 'n_106132:2025-11-09', 'n_106132:2025-11-17', 'n_106132:2025-11-18',
    'n_106132:2025-11-19', 'n_106132:2025-11-21', 'n_106132:2025-11-30',
  ]],
];
