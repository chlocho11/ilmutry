// A made-up sample family so the app is never empty in demo mode.
export function sampleFamily(userId) {
  const F = 'sample-family', t = new Date().toISOString();
  const P = (id, name, extra = {}) => ({ id, family_id: F, name, other_name: null, call_name: null, aliases: [], born_year: null, birthplace: null, language: null, gender: 'u', is_storyteller: false, portrait_line: null, photo_path: null, created_at: t, ...extra });
  const people = [
    P('p-ahma', 'Tan Siew Lan', { other_name: '陈秀兰', call_name: 'Ah Ma', born_year: 1945, birthplace: 'Ipoh', language: 'Hokkien', gender: 'f', is_storyteller: true, portrait_line: 'A quietly strong woman who found music in the rain and never stopped working.' }),
    P('p-ahkong', 'Lim Ah Kow', { other_name: '林亚九', call_name: 'Ah Kong', born_year: 1942, gender: 'm', language: 'Hokkien' }),
    P('p-ahtai', 'Ah Tai', { other_name: '阿太', gender: 'f' }),
    P('p-hock', 'Ah Hock', { other_name: '亚福', gender: 'm' }),
    P('p-papa', 'Lim Wei Ming', { call_name: 'Papa', born_year: 1970, gender: 'm' }),
    P('p-mei', 'Lim Mei Ling', { call_name: 'Auntie Mei', born_year: 1972, gender: 'f' }),
    P('p-wei', 'Lim Wei Jie', { call_name: 'Uncle Wei', born_year: 1975, gender: 'm' }),
    P('p-you', 'You', { call_name: 'You', born_year: 2004 }),
  ];
  const R = (a, b, kind) => ({ id: 'r-' + a + b + kind, family_id: F, a, b, kind, created_at: t });
  const relations = [R('p-ahtai', 'p-ahma', 'parent'), R('p-ahtai', 'p-hock', 'parent'), R('p-ahkong', 'p-ahma', 'spouse'),
    ...['p-papa', 'p-mei', 'p-wei'].flatMap(c => [R('p-ahma', c, 'parent'), R('p-ahkong', c, 'parent')]), R('p-papa', 'p-you', 'parent')]
    .map(r => (r.kind === 'spouse' && r.a > r.b ? { ...r, a: r.b, b: r.a } : r));
  const S = (id, year, title, place, scene, original, en, ms, summary, ask, extra = {}) => ({ id, family_id: F, person_id: 'p-ahma', year, approx: false, is_today: false, title, place, scene, original, en, ms, summary, ask, status: 'published', audio_path: null, photo_path: null, chat_id: null, created_at: t, updated_at: t, ...extra });
  const stories = [
    S('s1', 1951, 'The wooden house on stilts', 'Kampung Simee, Ipoh', 'kampung', '我们的房子是木头做的。下雨的时候，屋顶叮叮咚咚，好像在唱歌。', 'Our house was made of wood. When it rained, the zinc roof went ding ding dong, as if it was singing.', 'Rumah kami diperbuat daripada kayu. Bila hujan, bumbung zink berbunyi ting ting tong, seolah-olah menyanyi.', 'She grew up in a wooden stilt house in Kampung Simee.', ['What games did you play with your brother?', 'Who cooked at home?']),
    S('s2', 1955, 'Three kilometres to school', 'SJK(C) Ipoh', 'school', '每天早上走路去学校。鞋子破了，就光脚走。', 'Every morning I walked to school. When my shoes tore, I walked barefoot.', 'Setiap pagi saya berjalan kaki ke sekolah. Bila kasut koyak, saya berkaki ayam.', 'She walked to school every day, barefoot when her shoes tore.', ['Who was your favourite teacher?', 'Did you ever get into trouble?']),
    S('s3', 1962, 'Kuih at the morning market', 'Pasar Besar Ipoh', 'stall', '一块 kuih 卖五分钱。全部卖完，才可以回家。', 'One kuih was five cents. I could only go home once everything was sold.', 'Sebiji kuih lima sen. Saya hanya boleh pulang selepas semuanya habis dijual.', 'As a teenager she sold kuih with her mother until every piece was gone.', ['Which kuih sold the fastest?', 'What did you do on rainy days?']),
    S('s4', 1968, 'Meeting Ah Kong', 'Ipoh', 'shophouse', '你阿公每天来买 kuih，买到第三十天，才敢跟我讲话。', 'Your Ah Kong came to buy kuih every day. Only on the thirtieth day did he dare to speak to me.', 'Ah Kong kamu datang membeli kuih setiap hari. Hanya pada hari ketiga puluh barulah dia berani bercakap dengan saya.', 'Ah Kong bought her kuih for thirty days before he dared to talk to her.', ['What were his first words?', 'What food was at the wedding?']),
    S('s5', 1980, 'Two bags and three children', 'Pudu, Kuala Lumpur', 'bus', '我们坐巴士来吉隆坡，只带了两个箱子，还有三个孩子。', 'We came to Kuala Lumpur by bus, with only two bags and three children.', 'Kami datang ke Kuala Lumpur dengan bas, membawa dua beg dan tiga orang anak sahaja.', 'The family moved to KL by bus with two bags and three children.', ['Where did you live first?', 'What surprised you about KL?']),
    S('s6', null, 'What she wants us to remember', 'Cheras, Kuala Lumpur', 'today', '做人要勤劳，也要懂得感恩。', 'Work hard, and never forget to be grateful.', 'Rajin bekerja, dan jangan lupa bersyukur.', 'Her one piece of advice: work hard and be grateful.', ['What are you most proud of?', 'What do you wish you had done?'], { is_today: true }),
  ];
  const L = (story_id, person_id, mention) => ({ story_id, person_id, mention });
  const story_people = [L('s1', 'p-ahtai', 'my mother'), L('s1', 'p-hock', 'Ah Hock'), L('s2', 'p-hock', 'Ah Hock'), L('s3', 'p-ahtai', 'my mother'), L('s4', 'p-ahkong', 'your Ah Kong'),
    L('s5', 'p-ahkong', 'Ah Kong'), L('s5', 'p-papa', 'three children'), L('s5', 'p-mei', 'three children'), L('s5', 'p-wei', 'three children')];
  const T = (id, zh, en, why, story_id) => ({ id, family_id: F, person_id: 'p-ahma', zh, en, why, story_id, created_at: t });
  const traits = [T('t1', '勤劳', 'Hardworking', 'She stayed at the market until every last kuih was sold.', 's3'), T('t2', '坚强', 'Quietly strong', 'Torn shoes never stopped her from walking to school.', 's2'),
    T('t3', '乐观', 'Finds the music in things', 'Even the rain on a zinc roof sounded like a song to her.', 's1'), T('t4', '感恩', 'Grateful', 'After a whole life, her one piece of advice is gratitude.', 's6')];
  const M = (id, author_name, body) => ({ id, family_id: F, person_id: 'p-ahma', author_name, body, created_by: userId, created_at: t });
  const memories = [M('m1', 'Auntie Mei', 'She still packs extra kuih for every visitor, even when we say we are full.'), M('m2', 'Cousin Jia Yi', 'She taught me to count in Hokkien using coins from her purse.')];
  return {
    families: [{ id: F, name: 'The Lim family (sample)', invite_code: 'SAMPLE', created_by: userId, created_at: t, sample: true }],
    family_members: [{ family_id: F, user_id: userId, role: 'owner', display_name: 'You', person_id: 'p-you', joined_at: t }],
    people, relations, stories, story_people, traits, memories, chats: [],
  };
}
