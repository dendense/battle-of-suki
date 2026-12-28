// Naskah film (mode Director). Berkas ini hanya data, jadi bisa dibaca game dan juga alat pembuat dokumen (tools/filmdoc.mjs).
//
// Satu baris: [siapa, teks, { pause: jeda sesudahnya dalam detik, loud: teriakan, radio: lewat radio helm, take: rekaman ke-n untuk teks yang sama,
// shot: gambar yang diminta saat baris ini diucapkan }]
// Siapa: VO narasi Sergeant bertahun-tahun kemudian, SGT Sergeant saat kejadian, selebihnya kunci di names.js.
// {SGT} diganti "Sergeant <nama pemain>".

const L = { loud: 1 }, P = (s) => ({ pause: s }), LP = (s) => ({ loud: 1, pause: s });

// Adegan yang gambarnya sudah dipatok waktu: [nomor gambar, detik, baris]
export const TIMED = {
  // Latar: tahun 6969, setelah empat benua besar Ngawi terpecah
  sunder: [
    [0, 3.6, ['VO', 'It was the year 6969. The four great continents of Ngawi had broken apart.', P(0.6)]],
    [0, 9.4, ['VO', 'East Ngawi. West Ngawi. South Ngawi. North Ngawi.', P(0.7)]],
    [0, 13.6, ['VO', 'And in the cracks between them, the dictators of Suki built a wall.', P(0.6)]],
  ],
  prolog: [
    [0, 3.4, ['VO', 'They told us the beach was asleep.', P(1.1)]],
    [0, 7.6, ['VO', 'Three weeks of listening, and nothing moved out there but the flags.']],
    [1, 0.8, ['VO', 'A wall that long, and no one standing on it. Nobody asked why.']],
    [2, 0.6, ['VO', 'When people ask me about Suki, I always start with the quiet.']],
  ],
  orbit: [
    [0, 1.0, ['KING', 'Soldiers of Ngawi. This is Nasir, your Warlord.', P(0.5)]],
    [0, 4.4, ['KING', 'Emperor Reza Auditore gave me one order. The dictators of Suki end tonight.', P(0.4)]],
    [0, 9.0, ['KING', 'His deputy, Ladesh Gimank, asked how many of you come home. I said all of you.', P(0.3)]],
    [1, 0.4, ['CPL', 'Sergeant? Is it always this loud?', P(0.3)]],
    [1, 2.9, ['SGT', 'No. It goes quiet right before the door opens.', P(0.2)]],
    [1, 6.0, ['SGT', 'That part is worse.', P(0.6)]],
    [2, 0.3, ['CPL', 'You are terrible at this.', P(0.2)]],
    [2, 2.4, ['SGT', 'So I have been told.', P(0.7)]],
    [2, 5.0, ['MED', 'Did you eat, child?', P(0.3)]],
    [3, 0.1, ['CPL', 'I could not, Bunda.', P(0.3)]],
    [3, 2.0, ['MED', 'Then you eat with me, after. I am not asking.', P(0.5)]],
    [4, 0.4, ['CAPT', 'Listen up. Rifles stay on your backs. They will not scratch a tower.', P(0.2)]],
    [4, 5.0, ['CAPT', 'Get low before you raise that shield, or it takes your legs.', P(0.4)]],
    [4, 9.4, ['CAPT', 'I counted two hundred and ninety-six of you getting on. I will count again.']],
  ],
  intro: [
    [1, 0.4, ['FUAD', 'Garuda Fleet, General Fuad. Separation in three, two, one.']],
    [1, 3.9, ['FUAD', 'Release. All dropships away.']],
    [1, 7.2, ['PILOT', 'Garuda Six is clear of AMBATROUS. Taking her down.']],
    [2, 0.5, ['PILOT', 'Rain, crosswind, no visibility. Thirty seconds.']],
    [2, 4.4, ['CPL', 'What do I do with my hands?', P(0.3)]],
    [2, 6.5, ['SGT', 'Hold on to my pack.', P(0.4)]],
    [2, 8.8, ['PILOT', 'Ten seconds. Bring them back, Captain.']],
    [3, 3.4, ['CAPT', 'Out. Slow. Thumbs on your shields.']],
    [3, 7.4, ['CPL', 'Where is everybody?', P(0.5)]],
    [3, 10.6, ['CAPT', 'Hold. Nobody move.']],
    [4, 0.7, ['CPL', 'Sergeant, the sand is moving.']],
    [4, 4.0, ['FUAD', 'Captain, I have a heat spike under your feet. Under your feet, do you copy?']],
    [4, 11.6, ['CAPT', 'They were under us the whole time.']],
    [5, 0.5, ['CAPT', 'TOWERS! GET TO THE ROCKS! RUN!', L]],
    [6, 1.5, ['PILOT', 'Garuda Three is hit! Garuda Three is...', L]],
    [7, 0.6, ['VO', 'The first hundred of us were gone in eleven seconds.', P(0.3)]],
    [7, 4.2, ['VO', 'I have checked that number. I keep checking it.']],
    [8, 5.2, ['CAPT', 'Sergeant! Look at me! You stay here, you die here! Up!', L]],
  ],
  orbital: [
    [0, 0.3, ['FUAD', 'Pakcik, this is Fuad. AMBATROUS has guidance on all three towers.', P(0.1)]],
    [0, 4.6, ['FUAD', 'Get your people flat. Missiles away.']],
    [2, 0.8, ['CPL', 'Is that it?', P(0.4)]],
    [2, 2.4, ['CAPT', 'Wait.', P(0.7)]],
    [2, 4.3, ['CPL', 'Nothing is moving in there. Captain, nothing is moving!', L]],
    [3, 0.5, ['CPL', 'No. No, no, no...', L]],
    [3, 2.6, ['CAPT', 'DOWN! GET DOWN!', L]],
    [4, 0.2, ['FUAD', 'Three direct hits and not a scratch. They are shielded.', P(0.2)]],
    [4, 4.2, ['FUAD', 'I have nothing bigger, Captain. I am sorry.']],
    [5, 2.2, ['GATOT', 'General, HAMMER here. That shield stops short of the ground. You can walk under it.']],
    [5, 7.0, ['FUAD', 'Walk under it with what?', P(0.2)]],
    [5, 8.8, ['AMBA', 'With ninety kilos of bad manners in a suitcase. Somebody come and get us.']],
  ],
  fall0: [[0, 3.9, ['CPL', 'It is falling. It is actually falling!', L]], [1, 1.6, ['CAPT', 'That is one.']]],
  fall1: [[0, 4.2, ['RUSDI', 'TIMBER!', L]], [1, 1.6, ['CAPT', 'Two.']]],
  fall2: [
    [1, 2.2, ['CAPT', 'Three.', P(0.4)]],
    [2, 1.4, ['GATOT', 'He said he would not let go.', P(1.0)]],
    [2, 5.0, ['VO', 'Private Hendra Alas Daun. He carried it for eleven minutes.', P(0.5)]],
    [2, 9.0, ['VO', 'I have carried him ever since.', P(0.8)]],
  ],
  // Penyerbuan ke dalam benteng
  storm: [
    [0, 0.5, ['FUAD', 'Captain. The last tower took the gate down with it. The wall is open.', P(0.3)]],
    [0, 5.4, ['CAPT', 'All night I told you to leave your rifles on your backs.', P(0.7)]],
    [0, 7.4, ['CAPT', 'Take them off.', P(0.4)]],
    [1, 0.2, ['KING', 'Soldiers of Ngawi. Go in.', P(0.2)]],
    [1, 2.6, ['FUAD', 'AMBATROUS to every Garuda. Over the wall. Put them all inside.', P(0.2)]],
    [1, 6.4, ['CAPT', 'FOR HENDRA! FOR NGAWI!', L]],
    [3, 1.0, ['CPL', 'LEFT SIDE! LEFT SIDE!', L]],
    [4, 0.8, ['CPL', 'Say when, Sergeant!', LP(0.2)]],
    [4, 2.6, ['SGT', 'WHEN!', { loud: 1, take: 3 }]],
    [5, 3.6, ['FUAD', 'The keep, Captain. That is the last door.']],
    [6, 1.0, ['FUAD', 'All ships, this is Fuad. The fortress is ours.', P(1.2)]],
  ],
  end: [
    [0, 1.2, ['FUAD', 'It is quiet in there now. Captain, what do you need?', P(1.0)]],
    [0, 6.0, ['CAPT', 'Blankets.']],
    [1, 0.8, ['KING', '{SGT}. This is Nasir. I have told the Emperor that Suki has fallen.', P(0.3)]],
    [1, 5.4, ['KING', 'He asked me who did it. I am sending him your names.']],
    [2, 0.9, ['MED', 'Aimar. There is a boy in my tent, wet to the bone, asking for you.', P(0.3)]],
    [2, 5.6, ['MED', 'He has your nose.', P(1.0)]],
    [2, 8.4, ['AIMAR', 'I said he could swim.', P(1.2)]],
    [2, 11.4, ['GATOT', 'I am late.', P(0.6)]],
    [2, 13.4, ['RUSDI', 'She will sing it again.', P(0.8)]],
    [3, 0.8, ['CAPT', 'Count who is still with us. Then we carry the others home.', P(0.8)]],
    [3, 6.2, ['VO', 'We were two hundred and ninety-six when the door opened.', P(0.3)]],
    [3, 10.2, ['VO', 'I can still give you every name.', P(0.6)]],
    [3, 13.0, ['VO', 'I start with his.']],
    [4, 1.4, ['VO', 'They told us the beach was asleep.', { pause: 1.4, take: 2 }]],
    [4, 5.6, ['VO', 'It is now.']],
  ],
};

// Percakapan yang mengikuti kejadian. Kamera sutradara berpindah ke siapa pun yang sedang bicara.
export const BEATS = {
  // Lari pertama dan batu pertama, sebelum serangan dari orbit
  rock: [
    ['CAPT', 'Put that rifle away! It cannot feel you, it can only find you!', { loud: 1, pause: 0.5, shot: 'defy' }],
    ['CAPT', 'Shield down! Let it charge! You get five seconds out of it, so count them!', LP(0.5)],
    ['CPL', 'He was right next to me. I had mine up and he was right next to me.', P(0.6)],
    ['CAPT', 'Corporal. How far is the next rock?', P(0.7)],
    ['CPL', 'Forty. Forty meters.', P(0.3)],
    ['CAPT', 'Then that is all there is in the world. Forty meters. Go.', P(0.1)],
  ],
  // Setelah serangan dari orbit gagal, menuju batu regu HAMMER
  to: [
    ['VO', 'Some of them stood up and fired anyway.', { pause: 0.5, shot: 'defy' }],
    ['VO', 'I have never once called it stupid.', { pause: 1.2, shot: 'fallen' }],
    ['VO', 'So we went to find four people sitting on a bomb.', P(1.4)],
    ['G9', 'We lost the ramp. We are not getting out. Tell my wife I...', P(0.8)],
    ['CAPT', 'Do not listen to it. Listen to your feet.', P(1.6)],
    ['RUSDI', 'Hey! Tall rock, dead ahead! Keep your head down, it is the only one you have!', L],
  ],
  meet: [
    ['SGT', 'You are HAMMER?', P(0.3)],
    ['GATOT', 'Gatot. Rusdi. Aimar. They call us the Three Great Men.', P(0.2)],
    ['AMBA', 'They call themselves that. I am Amba. I talk to the bomb.', P(0.4)],
    ['SGT', 'What do you need?', P(0.3)],
    ['GATOT', 'Cover. When it looks at us, we go down. Every time. You say when.', P(0.5)],
    ['SGT', 'When.', P(0.1)],
  ],
  // Menara 1, WOTAN: tanpa cela. rest0-n: saat koper diletakkan di balik batu ke-n
  crash: [['PILOT', 'Engines are gone! Look out below! Look out below!', L]],
  'rest0-1': [
    ['GATOT', 'Down. Twelve seconds, rock to rock.', P(0.3)],
    ['RUSDI', 'Eleven.', P(0.5)],
    ['AMBA', 'She did not even wake up.', P(0.5)],
  ],
  down0: [['CAPT', 'Sergeant is hit! BUNDA! BUNDA RAHMA!', L]],
  down1: [['MED', 'Hey. Look at me, child. Not at the sky. At me.', P(0.2)]],
  down2: [['MED', 'Rude, stubborn pulse. Good. Up you get.', P(0.3)]],
  risen: [['VO', 'People ask me if I saw a light.', P(0.5)], ['VO', 'I saw a woman in the rain who was angry with me for dying.', P(0.6)]],
  'rest0-2': [
    ['AIMAR', 'My brother is on Garuda Three.', P(1.0)],
    ['GATOT', 'Aimar...', P(0.7)],
    ['AIMAR', 'He is a good swimmer. They were close to the water.', P(1.0)],
  ],
  'rest0-3': [
    ['CPL', 'Do they ever miss a step?', P(0.3)],
    ['SGT', 'Not that I have seen.', P(0.4)],
    ['RUSDI', 'Three Great Men, Corporal. It is on the posters.', P(0.3)],
    ['AMBA', 'There are no posters.', P(0.6)],
  ],
  'rest0-4': [['CAPT', 'Missiles did nothing. There has to be a way in. Sergeant, scan it.', P(0.2)]],
  scan: [
    ['AIMAR', 'There. Vents, right at its feet. The guns cannot tilt that low.', P(0.3)],
    ['AMBA', 'She fits. Oh, she fits.', P(0.6)],
  ],
  'rest0-5': [
    ['CPL', 'Do you ever look up at it?', P(0.5)],
    ['SGT', 'I stopped.', P(0.7)],
  ],
  'rest0-6': [
    ['GATOT', 'No more rocks after this one. From here, we are the rock.', P(0.5)],
    ['CAPT', 'First row takes it until it is dry, then drops back. Nobody is brave alone tonight. Clear?', P(0.2)],
    ['CPL', 'Clear.', P(0.3)],
    ['RUSDI', 'Can I say something?', P(0.3)],
    ['GATOT', 'No.', P(0.6)],
  ],
  last0: [['CAPT', 'SHIELDS UP! STAY LOW! MOVE!', L]],
  swap: [
    [['CAPT', 'First row is dry! SWITCH!', L]],
    [['HENDRA', 'I have got it! I have got it, go!', L]], // pertama kali terdengar; belum ada yang tahu namanya
    [['CAPT', 'SWITCH! Ten more meters!', L]],
  ],
  plant0: [
    ['AMBA', 'Case is down. Give me fifteen seconds.', P(0.3)],
    ['RUSDI', 'Take ten.', P(0.2)],
    ['AMBA', 'You want ten, you come and do it.', P(1.4)],
    ['GATOT', 'Amba.', P(0.5)],
    ['AMBA', 'Green. Green. And red.', P(0.2)],
  ],
  retreat0: [['AMBA', 'She is awake! RUN!', L]],
  // Menara 2, FAFNIR: tangan kiri Rusdi terkena, dan sejak itu semuanya berat. Sebagian perjalanan dilompati
  reach1: [
    ['FUAD', 'HAMMER, AMBATROUS has dropped your second case. FAFNIR is next, right flank.', P(0.3)],
    ['RUSDI', 'Of course there is a second case.', P(0.8)],
    ['VO', 'WOTAN was the one we did right. Every step of it.', P(0.7)],
    ['VO', 'Then there was FAFNIR.', P(0.6)],
  ],
  meet1: [['GATOT', 'Same as before. Nobody gets clever. Lift.', P(0.1)]],
  hurt1: [
    ['RUSDI', 'AAH! My hand! My HAND!', LP(0.5)],
    ['GATOT', 'Show me. Rusdi, show me.', P(0.4)],
    ['RUSDI', 'It is a hand. I have got another one.', P(0.4)],
    ['GATOT', 'That is the one you carry with.', P(0.6)],
    ['RUSDI', 'Then it knows the job. LIFT!', P(0.1)],
  ],
  'rest1-1': [
    ['AMBA', 'Hold still. I am tying it to the handle.', P(0.3)],
    ['RUSDI', 'To the handle?', P(0.3)],
    ['AMBA', 'Do you want to let go or not?', P(0.9)],
    ['RUSDI', 'Tie it tight.', P(0.5)],
  ],
  slip: [
    [['GATOT', 'UP! Get it up! Do not stop here!', L]],
    [['AIMAR', 'Rusdi, let me take it!', L]],
    [['RUSDI', 'I SAID I HAVE GOT IT!', L]],
  ],
  go1: [['VO', 'I could hear him through the rain. Every step, the same small sound.', P(0.5)]],
  'rest1-2': [
    ['CPL', 'Captain, how many are we?', P(0.4)],
    ['CAPT', 'Enough.', P(0.5)],
    ['CPL', 'How many?', P(0.9)],
    ['CAPT', 'Ask me when it is light.', P(0.7)],
  ],
  'rest1-3': [
    ['GATOT', 'Rusdi. Look at me. Can you do one more run?', P(0.4)],
    ['RUSDI', 'Ask me something else.', P(0.4)],
    ['GATOT', 'Can you?', P(0.9)],
    ['RUSDI', 'When this is over I am never carrying anything again. Not even rice.', P(0.4)],
    ['GATOT', 'That is a yes.', P(0.5)],
  ],
  last1: [['CAPT', 'ON ME! SHIELDS!', L]],
  plant1: [
    ['AMBA', 'Same as before. Nobody talk to me.', P(1.8)],
    ['RUSDI', 'Somebody untie me from the bomb.', P(0.4)],
    ['AMBA', 'Oh. Right.', P(1.2)],
    ['AMBA', 'Red. Go.', P(0.1)],
  ],
  retreat1: [['GATOT', 'BACK! EVERYONE BACK!', L]],
  // Menara 3, NIDHÖGG
  reach2: [
    ['FUAD', 'Last case, right at the gate. It knows you are coming now.', P(0.5)],
    ['KING', 'This is Nasir. I can see you from up here. Every one of you.', P(0.9)],
  ],
  meet2: [
    ['GATOT', 'Rusdi?', P(0.4)],
    ['RUSDI', 'One good hand. Lift.', P(0.1)],
  ],
  shot2: [
    ['RUSDI', 'I cannot close it! Gatot, I cannot close my hand!', LP(0.4)],
    ['CAPT', 'RUSDI IS HIT! Keep moving! Get to the rock!', P(0.1)],
  ],
  'rest2-1': [
    ['MED', 'Let me see them. Both of them.', P(0.6)],
    ['RUSDI', 'I can still push. Bunda, I can push it with my back.', P(0.4)],
    ['MED', 'No, child. You are finished carrying.', P(1.0)],
    ['GATOT', 'We need a fourth.', P(0.7)],
    ['HENDRA', 'I can carry.', P(0.4)],
    ['GATOT', 'Who are you?', P(0.3)],
    ['HENDRA', 'Private Hendra Alas Daun. I was in your wall at WOTAN.', P(0.3)],
    ['AIMAR', 'Front row?', P(0.3)],
    ['HENDRA', 'Front row.', P(0.6)],
    ['GATOT', 'Take his side.', P(0.4)],
  ],
  join2: [
    ['RUSDI', 'Hendra. Do not let them drop her.', P(0.5)],
    ['HENDRA', 'I will not let go.', P(0.5)],
  ],
  'rest2-2': [
    ['AIMAR', 'When we get home, what is the first thing?', P(0.4)],
    ['AMBA', 'Sleep.', P(0.6)],
    ['GATOT', 'My daughter sings at her school on Thursday.', P(0.5)],
    ['HENDRA', 'What does she sing?', P(0.4)],
    ['GATOT', 'Loudly.', P(0.8)],
    ['CPL', 'What day is it?', P(0.9)],
    ['GATOT', 'Thursday.', P(1.4)],
  ],
  'rest2-3': [
    ['AMBA', 'Do you hear that? It changed pitch.', P(0.3)],
    ['SGT', 'What does that mean?', P(0.4)],
    ['AMBA', 'I think it is afraid of us.', P(0.8)],
    ['GATOT', 'One more.', P(0.4)],
    ['AIMAR', 'One more.', P(0.4)],
    ['HENDRA', 'One more.', P(0.5)],
    ['AMBA', 'Say when, {SGT}.', P(1.0)],
    ['SGT', 'When.', { pause: 0.1, take: 2 }],
  ],
  last2: [['CAPT', 'EVERY SHIELD WE HAVE! GO!', L]],
  // Sinar besar menyapu di belakang koper: Aimar dan Amba terpental, tinggal dua orang yang menarik
  beam2: [['CAPT', 'BEAM! BEHIND US!', L]],
  thrown2: [
    ['GATOT', 'AIMAR! AMBA!', LP(0.4)],
    ['AMBA', 'Alive! We are alive! Do not stop!', P(0.2)],
    ['CAPT', 'I have got them! Take the bomb! GO!', P(0.4)],
    ['GATOT', 'Two of us. We cannot lift it.', P(0.4)],
    ['HENDRA', 'Then we drag it.', P(0.2)],
  ],
  drag2: [
    ['HENDRA', 'Shield up. Left foot.', P(0.9)],
    ['GATOT', 'My leg is gone.', P(0.4)],
    ['HENDRA', 'Then use mine. Left foot.', P(1.0)],
  ],
  stumble2: [
    ['HENDRA', 'Gatot! Up! GET UP!', LP(0.5)],
    ['GATOT', 'I am up. I am up.', P(0.2)],
  ],
  plant2: [
    ['HENDRA', 'Case is down. Amba, talk to me.', P(0.3)],
    ['AMBA', 'Two clips on the left. Then the green switch.', { pause: 1.2, radio: 1 }],
    ['HENDRA', 'Green.', P(0.4)],
    ['AMBA', 'Now the trigger. Press it and let go. It will latch.', { pause: 0.8, radio: 1 }],
    ['HENDRA', 'Red.', P(0.2)],
  ],
  // Pelatuk bom tidak mau mengunci
  jam2: [
    ['HENDRA', 'It is not latching.', P(0.4)],
    ['AMBA', 'What do you mean?', { pause: 0.3, radio: 1 }],
    ['HENDRA', 'I let go and it goes dark. I hold it and it is red.', P(1.1)],
    ['AMBA', 'Then somebody has to hold it.', { pause: 1.4, radio: 1 }],
    ['GATOT', 'Give it to me.', P(0.6)],
    ['HENDRA', 'What day is it, Gatot?', P(0.8)],
    ['GATOT', 'Hendra, no.', P(0.5)],
    ['HENDRA', 'What day is it?', P(1.2)],
    ['GATOT', 'Thursday.', { pause: 0.7, take: 2 }],
    ['HENDRA', 'Then you are late. Go.', P(1.2)],
  ],
  retreat2: [
    ['CAPT', 'EVERYBODY BACK! FAR BACK! THIS ONE IS BIG!', LP(1.2)],
    ['RUSDI', 'Where is Hendra? WHERE IS HENDRA?', P(1.0)],
  ],
  stay2: [
    ['HENDRA', 'Sergeant. Are they clear?', { pause: 0.7, radio: 1 }],
    ['SGT', 'They are clear.', P(0.6)],
    ['HENDRA', 'Good.', { pause: 1.3, radio: 1 }],
    ['HENDRA', 'It is so quiet down here.', { pause: 1.0, radio: 1 }],
  ],
};

// Judul tempat dan waktu di pojok gambar
export const SLUGS = {
  sunder: ['THE YEAR 6969', 'After the four great continents of Ngawi broke apart'],
  orbit: ['LOW ORBIT, 03:12', 'Carrier AMBATROUS, Garuda Fleet of the Ngawi Empire'],
  beach: ['WESTERN SHORE OF SUKI, 03:31', 'Six hundred meters from the first tower'],
  meet: ['HAMMER', 'The Three Great Men, and Private Amba'],
  reach1: ['FAFNIR, 04:26', 'The second tower'],
  reach2: ['NIDHÖGG, 04:58', 'The last tower'],
  storm: ['THE GATE, 05:19', 'Fortress of the dictators of Suki'],
};

export const CREDITS = [
  ['', 'BATTLE OF SUKI', 1],
  ['The Sergeant', '{SGT}'],
  ['Emperor of Ngawi', 'Reza Auditore'],
  ['Deputy Emperor', 'Ladesh Gimank'],
  ['Warlord of the Ngawi Empire', 'King Nasir'],
  ['Commander, Garuda Fleet', 'General Fuad'],
  ['HAMMER', 'Private Gatot'], ['', 'Private Rusdi'], ['', 'Private Aimar'], ['', 'Private Amba'], ['', 'Private Hendra Alas Daun'],
  ['Medic', 'Bunda Rahma'],
  ['Company commander', 'Captain Pakcik'],
  ['First drop', 'Corporal Ryan'],
  ['Garuda Six', 'Major Elang Prahara'],
  ['Garuda Nine', 'Lieutenant Jatayu'],
  ['Sound effects', 'elevenlabs.io'],
  ['', 'In memory of Private Hendra Alas Daun, who did not let go', 2],
  ['', 'For the {LOST} who did not leave the beach', 2],
  ['', 'A Denslab Production', 1],
  ['', 'Copyright © 2026 Denslab Production', 2],
];

// Musik per adegan. Berkas musik buatan sendiri dipasang dengan nama yang diawali kodenya, misalnya audio/music/M01.mp3
export const SCORE = {
  M01: 'The Quiet', M02: 'Low Orbit', M03: 'The Drop', M04: 'Nobody Move', M05: 'What Slept Under the Sand', M06: 'Six Hundred Meters',
  M07: 'Three Arrows', M08: 'Four Pairs of Hands', M09: 'Carry', M10: 'Bunda', M11: 'The Wall We Are', M12: 'Fifteen Seconds',
  M13: 'That Is One', M14: 'One Good Hand', M15: 'Thursday', M16: 'One More', M17: 'Count', M18: 'Every Name',
  M19: 'Somebody Has to Hold It', M20: 'Rifles', M21: 'Unus Manet',
};

// Nama berkas suara untuk satu baris dialog, tanpa ekstensi. Nama pemain sengaja tidak ikut supaya berkasnya tetap cocok.
export const voiceKey = (who, text) => `${who}_${text.replace(/\{SGT\}/g, 'Sergeant').toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').split('-').slice(0, 8).join('-')}`;
