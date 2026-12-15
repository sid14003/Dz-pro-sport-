import {
  Team,
  WorldNationOverride,
  WorldNationSportId,
  WorldNationSportProfile,
  WorldNationStadiumEntry,
  WorldNationTrophyEntry,
} from '../types/dzsport';
import {
  CONTINENT_META,
  ContinentKey,
  COUNTRY_CATALOG,
  CountryMeta,
  federationToContinentKey,
  isPureCountryEntityName,
  makeCountryFlagDataUrl,
} from '../utils/countryFlags';

export const WORLD_NATION_SPORTS: Array<{ id: WorldNationSportId; labelAr: string; emoji: string }> = [
  { id: 'football', labelAr: 'كرة القدم', emoji: '⚽' },
  { id: 'basketball', labelAr: 'كرة السلة', emoji: '🏀' },
  { id: 'handball', labelAr: 'كرة اليد', emoji: '🤾' },
  { id: 'volleyball', labelAr: 'كرة الطائرة', emoji: '🏐' },
  { id: 'futsal', labelAr: 'فوتسال', emoji: '🥅' },
];

export interface WorldNationRecord {
  canonical: string;
  nameAr: string;
  nameLatin: string;
  code: string;
  continentKey: ContinentKey;
  continentNameAr: string;
  flagUrl: string;
  emojiFlag: string;
  bySport: Record<WorldNationSportId, WorldNationSportProfile>;
  linkedTeamIds: string[];
}

interface SeedNationDetails {
  football?: Partial<WorldNationSportProfile>;
  basketball?: Partial<WorldNationSportProfile>;
  handball?: Partial<WorldNationSportProfile>;
  volleyball?: Partial<WorldNationSportProfile>;
  futsal?: Partial<WorldNationSportProfile>;
}

const FEDERATION_AR_BY_SPORT: Record<ContinentKey, Record<WorldNationSportId, string>> = {
  africa: {
    football: 'الاتحاد الإفريقي لكرة القدم (CAF)',
    basketball: 'الاتحاد الإفريقي لكرة السلة (FIBA Africa)',
    handball: 'الاتحاد الإفريقي لكرة اليد (CAHB)',
    volleyball: 'الاتحاد الإفريقي للكرة الطائرة (CAVB)',
    futsal: 'الكاف - الفوتسال (CAF Futsal)',
  },
  europe: {
    football: 'الاتحاد الأوروبي لكرة القدم (UEFA)',
    basketball: 'الاتحاد الأوروبي لكرة السلة (FIBA Europe)',
    handball: 'الاتحاد الأوروبي لكرة اليد (EHF)',
    volleyball: 'الاتحاد الأوروبي للكرة الطائرة (CEV)',
    futsal: 'اليويفا - الفوتسال (UEFA Futsal)',
  },
  asia: {
    football: 'الاتحاد الآسيوي لكرة القدم (AFC)',
    basketball: 'الاتحاد الآسيوي لكرة السلة (FIBA Asia)',
    handball: 'الاتحاد الآسيوي لكرة اليد (AHF)',
    volleyball: 'الاتحاد الآسيوي للكرة الطائرة (AVC)',
    futsal: 'الاتحاد الآسيوي للفوتسال (AFC Futsal)',
  },
  south_america: {
    football: 'اتحاد أمريكا الجنوبية (CONMEBOL)',
    basketball: 'اتحاد الأمريكتين للسلة (FIBA Americas)',
    handball: 'اتحاد أمريكا الجنوبية والوسطى لليد (COSCABAL)',
    volleyball: 'اتحاد أمريكا الجنوبية للطائرة (CSV)',
    futsal: 'كونميبول للفوتسال (CONMEBOL Futsal)',
  },
  north_america: {
    football: 'اتحاد أمريكا الشمالية والوسطى (CONCACAF)',
    basketball: 'اتحاد الأمريكتين للسلة (FIBA Americas)',
    handball: 'اتحاد أمريكا الشمالية والكاريبي لليد (NACHC)',
    volleyball: 'اتحاد نورسيكا للطائرة (NORCECA)',
    futsal: 'كونكاكاف للفوتسال (CONCACAF Futsal)',
  },
  oceania: {
    football: 'اتحاد أوقيانوسيا لكرة القدم (OFC)',
    basketball: 'اتحاد أوقيانوسيا للسلة (FIBA Oceania)',
    handball: 'اتحاد أوقيانوسيا لليد (OCHF)',
    volleyball: 'اتحاد أوقيانوسيا للطائرة (OZVA)',
    futsal: 'أوقيانوسيا للفوتسال (OFC Futsal)',
  },
};

const st = (
  nameAr: string,
  nameLatin: string,
  cityAr: string,
  capacity?: number,
  isPrimary = true
): WorldNationStadiumEntry => ({
  nameAr,
  nameLatin,
  cityAr,
  capacity,
  isPrimary,
});

const tr = (
  competitionKey: string,
  titleAr: string,
  titleLatin: string,
  scope: WorldNationTrophyEntry['scope'],
  continent: WorldNationTrophyEntry['continent'],
  count: number,
  years?: string[]
): WorldNationTrophyEntry => ({
  competitionKey,
  titleAr,
  titleLatin,
  scope,
  continent,
  count,
  years,
});

const CURATED_NATIONS_DATA: Record<string, SeedNationDetails> = {
  Algeria: {
    football: {
      stadiums: [
        st('ملعب 5 جويلية 1962', 'Stade du 5 Juillet 1962', 'الجزائر', 64000, true),
        st('ملعب حسين آيت أحمد', 'Hocine Ait Ahmed Stadium', 'تيزي وزو', 50766, false),
        st('ملعب نيلسون مانديلا', 'Nelson Mandela Stadium', 'براقي', 40784, false),
        st('ملعب ميلود هدفي', 'Miloud Hadefi Stadium', 'وهران', 40143, false),
      ],
      trophies: [
        tr('afcon', 'كأس أمم إفريقيا', 'AFCON', 'continental', 'africa', 2, ['1990', '2019']),
        tr('arab_cup', 'كأس العرب', 'FIFA Arab Cup', 'regional', 'africa', 1, ['2021']),
      ],
    },
    basketball: {
      stadiums: [st('القاعة البيضوية محمد بوضياف', 'La Coupole d Alger', 'الجزائر', 15000)],
      trophies: [],
    },
    handball: {
      stadiums: [st('قاعة حرشة حسان', 'Salle Harcha Hacene', 'الجزائر', 8000)],
      trophies: [
        tr('caf_hb', 'كأس أمم إفريقيا لكرة اليد', 'African Handball Championship', 'continental', 'africa', 7, ['1981', '1983', '1985', '1987', '1989', '1996', '2014']),
      ],
    },
    volleyball: {
      stadiums: [st('قاعة حرشة حسان', 'Salle Harcha Hacene', 'الجزائر', 8000)],
      trophies: [
        tr('caf_vb', 'كأس أمم إفريقيا للكرة الطائرة', 'African Volleyball Championship', 'continental', 'africa', 2, ['1991', '1993']),
      ],
    },
    futsal: {
      stadiums: [st('القاعة البيضوية محمد بوضياف', 'La Coupole Arena', 'الجزائر', 15000)],
      trophies: [],
    },
  },
  Egypt: {
    football: {
      stadiums: [
        st('ستاد القاهرة الدولي', 'Cairo International Stadium', 'القاهرة', 75000, true),
        st('ستاد مصر بالعاصمة الإدارية', 'New Administrative Capital Stadium', 'القاهرة', 93940, false),
      ],
      trophies: [
        tr('afcon', 'كأس أمم إفريقيا', 'AFCON', 'continental', 'africa', 7, ['1957', '1959', '1986', '1998', '2006', '2008', '2010']),
      ],
    },
    basketball: {
      stadiums: [st('الصالة المغطاة باستاد القاهرة', 'Cairo Stadium Indoor Hall', 'القاهرة', 16900)],
      trophies: [
        tr('afrobasket', 'بطولة إفروباسكت', 'FIBA AfroBasket', 'continental', 'africa', 5, ['1962', '1964', '1970', '1975', '1983']),
      ],
    },
    handball: {
      stadiums: [st('الصالة المغطاة باستاد القاهرة', 'Cairo Stadium Indoor Hall', 'القاهرة', 16900)],
      trophies: [
        tr('caf_hb', 'كأس أمم إفريقيا لكرة اليد', 'African Handball Championship', 'continental', 'africa', 9, ['1991', '1992', '2000', '2004', '2008', '2016', '2020', '2022', '2024']),
      ],
    },
    volleyball: {
      stadiums: [st('الصالة المغطاة باستاد القاهرة', 'Cairo Stadium Indoor Hall', 'القاهرة', 16900)],
      trophies: [
        tr('caf_vb', 'كأس أمم إفريقيا للكرة الطائرة', 'African Volleyball Championship', 'continental', 'africa', 9, ['1976', '1983', '2005', '2007', '2009', '2011', '2013', '2015', '2023']),
      ],
    },
    futsal: {
      stadiums: [st('صالة 6 أكتوبر الرياضية', '6th of October Hall', 'الجيزة', 5200)],
      trophies: [
        tr('caf_futsal', 'كأس أمم إفريقيا للفوتسال', 'AFCON Futsal', 'continental', 'africa', 3, ['1996', '2000', '2004']),
      ],
    },
  },
  Morocco: {
    football: {
      stadiums: [
        st('المجمع الرياضي الأمير مولاي عبد الله', 'Prince Moulay Abdellah Stadium', 'الرباط', 69500, true),
        st('ملعب طنجة الكبير', 'Ibn Batouta Stadium', 'طنجة', 65000, false),
        st('المركب الرياضي محمد الخامس', 'Stade Mohammed V', 'الدار البيضاء', 45891, false),
      ],
      trophies: [
        tr('afcon', 'كأس أمم إفريقيا', 'AFCON', 'continental', 'africa', 1, ['1976']),
      ],
    },
    basketball: {
      stadiums: [st('قاعة مولاي عبد الله بالرباط', 'Salle Moulay Abdellah', 'الرباط', 10000)],
      trophies: [tr('afrobasket', 'بطولة إفروباسكت', 'FIBA AfroBasket', 'continental', 'africa', 1, ['1965'])],
    },
    handball: {
      stadiums: [st('قاعة ابن ياسين', 'Salle Ibn Yassine', 'الرباط', 5000)],
      trophies: [],
    },
    volleyball: {
      stadiums: [st('قاعة مولاي عبد الله', 'Salle Moulay Abdellah', 'الرباط', 10000)],
      trophies: [],
    },
    futsal: {
      stadiums: [st('قاعة الأمير مولاي عبد الله', 'Moulay Abdellah Arena', 'الرباط', 10000)],
      trophies: [
        tr('caf_futsal', 'كأس أمم إفريقيا للفوتسال', 'AFCON Futsal', 'continental', 'africa', 3, ['2016', '2020', '2024']),
        tr('arab_futsal', 'كأس العرب للفوتسال', 'Arab Futsal Cup', 'regional', 'africa', 3, ['2021', '2022', '2023']),
      ],
    },
  },
  Tunisia: {
    football: {
      stadiums: [st('الملعب الأولمبي حمادي العقربي برادس', 'Stade Olympique Hammadi Agrebi', 'رادس', 60000)],
      trophies: [tr('afcon', 'كأس أمم إفريقيا', 'AFCON', 'continental', 'africa', 1, ['2004'])],
    },
    basketball: {
      stadiums: [st('القاعة متعددة الرياضات برادس', 'Salle Omnisports de Rades', 'رادس', 17000)],
      trophies: [tr('afrobasket', 'بطولة إفروباسكت', 'FIBA AfroBasket', 'continental', 'africa', 3, ['2011', '2017', '2021'])],
    },
    handball: {
      stadiums: [st('القاعة متعددة الرياضات برادس', 'Salle Omnisports de Rades', 'رادس', 17000)],
      trophies: [
        tr('caf_hb', 'كأس أمم إفريقيا لكرة اليد', 'African Handball Championship', 'continental', 'africa', 10, ['1974', '1976', '1979', '1994', '1998', '2002', '2006', '2010', '2012', '2018']),
      ],
    },
    volleyball: {
      stadiums: [st('قصر الرياضة بالمنزه', 'Palais des Sports El Menzah', 'تونس', 5500)],
      trophies: [
        tr('caf_vb', 'كأس أمم إفريقيا للكرة الطائرة', 'African Volleyball Championship', 'continental', 'africa', 11),
      ],
    },
  },
  Cameroon: {
    football: {
      stadiums: [
        st('ملعب بول بيا أوليمبي', 'Olembe Stadium', 'ياوندي', 60000, true),
        st('ملعب جابوما', 'Japoma Stadium', 'دوالا', 50000, false),
      ],
      trophies: [
        tr('afcon', 'كأس أمم إفريقيا', 'AFCON', 'continental', 'africa', 5, ['1984', '1988', '2000', '2002', '2017']),
        tr('olympics', 'الألعاب الأولمبية', 'Olympic Games', 'olympic', 'world', 1, ['2000']),
      ],
    },
    volleyball: {
      stadiums: [st('قصر الرياضة ياوندي', 'Palais des Sports Yaounde', 'ياوندي', 5200)],
      trophies: [tr('caf_vb', 'كأس أمم إفريقيا للكرة الطائرة', 'African Volleyball Championship', 'continental', 'africa', 2)],
    },
  },
  Nigeria: {
    football: {
      stadiums: [st('ملعب غودسويل أكبابيو الدولي', 'Godswill Akpabio Stadium', 'أويو', 30000)],
      trophies: [
        tr('afcon', 'كأس أمم إفريقيا', 'AFCON', 'continental', 'africa', 3, ['1980', '1994', '2013']),
        tr('olympics', 'الألعاب الأولمبية', 'Olympic Games', 'olympic', 'world', 1, ['1996']),
      ],
    },
    basketball: {
      stadiums: [st('صالة موشود أبيولا الوطنية', 'Moshood Abiola Arena', 'أبوجا', 3000)],
      trophies: [tr('afrobasket', 'بطولة إفروباسكت', 'FIBA AfroBasket', 'continental', 'africa', 1, ['2015'])],
    },
  },
  'Ivory Coast': {
    football: {
      stadiums: [st('ملعب الحسن واتارا الأولمبي', 'Alassane Ouattara Stadium', 'أبيدجان', 60000)],
      trophies: [tr('afcon', 'كأس أمم إفريقيا', 'AFCON', 'continental', 'africa', 3, ['1992', '2015', '2023'])],
    },
    basketball: {
      stadiums: [st('قصر الرياضة تريشفيل', 'Palais des Sports de Treichville', 'أبيدجان', 3500)],
      trophies: [tr('afrobasket', 'بطولة إفروباسكت', 'FIBA AfroBasket', 'continental', 'africa', 2, ['1981', '1985'])],
    },
  },
  Ghana: {
    football: {
      stadiums: [st('ملعب أكرا الرياضي', 'Accra Sports Stadium', 'أكرا', 40000)],
      trophies: [tr('afcon', 'كأس أمم إفريقيا', 'AFCON', 'continental', 'africa', 4, ['1963', '1965', '1978', '1982'])],
    },
  },
  Senegal: {
    football: {
      stadiums: [st('ملعب عبد الله واد الأولمبي', 'Diamniadio Olympic Stadium', 'ديامنياديو', 50000)],
      trophies: [tr('afcon', 'كأس أمم إفريقيا', 'AFCON', 'continental', 'africa', 1, ['2021'])],
    },
    basketball: {
      stadiums: [st('صالة داكار أرينا', 'Dakar Arena', 'ديامنياديو', 15000)],
      trophies: [tr('afrobasket', 'بطولة إفروباسكت', 'FIBA AfroBasket', 'continental', 'africa', 5, ['1968', '1972', '1978', '1980', '1997'])],
    },
  },
  'DR Congo': {
    football: {
      stadiums: [st('ملعب الشهداء', 'Stade des Martyrs', 'كينشاسا', 80000)],
      trophies: [tr('afcon', 'كأس أمم إفريقيا', 'AFCON', 'continental', 'africa', 2, ['1968', '1974'])],
    },
  },
  Angola: {
    football: {
      stadiums: [st('ملعب 11 نوفمبر', 'Estadio 11 de Novembro', 'لواندا', 48500)],
    },
    basketball: {
      stadiums: [st('بافيلهاو دا سيداديلا', 'Pavilhao da Cidadela', 'لواندا', 6873)],
      trophies: [tr('afrobasket', 'بطولة إفروباسكت', 'FIBA AfroBasket', 'continental', 'africa', 11)],
    },
  },
  'South Africa': {
    football: {
      stadiums: [st('ملعب إف إن بي (سوكر سيتي)', 'FNB Stadium', 'جوهانسبرغ', 94736)],
      trophies: [tr('afcon', 'كأس أمم إفريقيا', 'AFCON', 'continental', 'africa', 1, ['1996'])],
    },
  },
  Zambia: {
    football: {
      stadiums: [st('ملعب الأبطال الوطنيين', 'National Heroes Stadium', 'لوساكا', 60000)],
      trophies: [tr('afcon', 'كأس أمم إفريقيا', 'AFCON', 'continental', 'africa', 1, ['2012'])],
    },
  },
  Sudan: {
    football: {
      stadiums: [st('ستاد الخرطوم', 'Khartoum Stadium', 'الخرطوم', 23000)],
      trophies: [tr('afcon', 'كأس أمم إفريقيا', 'AFCON', 'continental', 'africa', 1, ['1970'])],
    },
  },
  Ethiopia: {
    football: {
      stadiums: [st('ملعب أديس أبابا', 'Addis Ababa Stadium', 'أديس أبابا', 35000)],
      trophies: [tr('afcon', 'كأس أمم إفريقيا', 'AFCON', 'continental', 'africa', 1, ['1962'])],
    },
  },
  Congo: {
    football: {
      stadiums: [st('ملعب ألفونس ماسامبا-ديبا', 'Stade Alphonse Massamba-Debat', 'برازافيل', 33037)],
      trophies: [tr('afcon', 'كأس أمم إفريقيا', 'AFCON', 'continental', 'africa', 1, ['1972'])],
    },
  },
  'Central African Republic': {
    basketball: {
      stadiums: [st('قصر الرياضة بانغي', 'Palais Omnisports Bangui', 'بانغي', 4000)],
      trophies: [tr('afrobasket', 'بطولة إفروباسكت', 'FIBA AfroBasket', 'continental', 'africa', 2, ['1974', '1987'])],
    },
  },
  Brazil: {
    football: {
      stadiums: [
        st('ملعب ماراكانا', 'Estadio do Maracana', 'ريو دي جانيرو', 78838, true),
        st('ملعب ماني غارينشا الوطني', 'Estadio Nacional Mane Garrincha', 'برازيليا', 72788, false),
      ],
      trophies: [
        tr('world_cup', 'كأس العالم', 'FIFA World Cup', 'world', 'world', 5, ['1958', '1962', '1970', '1994', '2002']),
        tr('copa_america', 'كوبا أمريكا', 'Copa America', 'continental', 'south_america', 9),
        tr('olympics', 'الألعاب الأولمبية', 'Olympic Games', 'olympic', 'world', 2, ['2016', '2020']),
      ],
    },
    basketball: {
      stadiums: [st('صالة جيناسيو دو ماراكانازينيو', 'Ginasio do Maracanazinho', 'ريو دي جانيرو', 11800)],
      trophies: [
        tr('fiba_wc', 'بطولة العالم للسلة', 'FIBA World Cup', 'world', 'world', 2, ['1959', '1963']),
        tr('americup', 'بطولة أميريكاباسكت', 'FIBA AmeriCup', 'continental', 'south_america', 4),
      ],
    },
    volleyball: {
      stadiums: [st('جيناسيو دو ماراكانازينيو', 'Maracanazinho Arena', 'ريو دي جانيرو', 11800)],
      trophies: [
        tr('fivb_wc', 'بطولة العالم للطائرة', 'FIVB World Championship', 'world', 'world', 3, ['2002', '2006', '2010']),
        tr('olympics', 'الألعاب الأولمبية', 'Olympic Games', 'olympic', 'world', 3, ['1992', '2004', '2016']),
        tr('csv', 'بطولة أمريكا الجنوبية للطائرة', 'South American Championship', 'continental', 'south_america', 33),
      ],
    },
    futsal: {
      stadiums: [st('جيناسيو جيرالدينيو', 'Ginasio Geraldao', 'ريسيفي', 15000)],
      trophies: [
        tr('fifa_futsal_wc', 'كأس العالم للفوتسال', 'FIFA Futsal World Cup', 'world', 'world', 6, ['1989', '1992', '1996', '2008', '2012', '2024']),
        tr('copa_futsal', 'كوبا أمريكا للفوتسال', 'Copa America de Futsal', 'continental', 'south_america', 11),
      ],
    },
  },
  Argentina: {
    football: {
      stadiums: [
        st('ملعب مونومنتال', 'Estadio Mas Monumental', 'بوينس آيرس', 84567, true),
        st('ملعب ماريو ألبرتو كيمبس', 'Estadio Mario Alberto Kempes', 'قرطبة', 57000, false),
      ],
      trophies: [
        tr('world_cup', 'كأس العالم', 'FIFA World Cup', 'world', 'world', 3, ['1978', '1986', '2022']),
        tr('copa_america', 'كوبا أمريكا', 'Copa America', 'continental', 'south_america', 16),
        tr('olympics', 'الألعاب الأولمبية', 'Olympic Games', 'olympic', 'world', 2, ['2004', '2008']),
      ],
    },
    basketball: {
      stadiums: [st('صالة بولي ديبورتيفو إيسلاس مالفيناس', 'Polideportivo Islas Malvinas', 'مار ديل بلاتا', 8000)],
      trophies: [
        tr('fiba_wc', 'بطولة العالم للسلة', 'FIBA World Cup', 'world', 'world', 1, ['1950']),
        tr('olympics', 'الألعاب الأولمبية', 'Olympic Games', 'olympic', 'world', 1, ['2004']),
        tr('americup', 'بطولة أميريكاباسكت', 'FIBA AmeriCup', 'continental', 'south_america', 3),
      ],
    },
    futsal: {
      stadiums: [st('مجمع باركي روكا الأولمبي', 'Parque Roca Arena', 'بوينس آيرس', 15500)],
      trophies: [
        tr('fifa_futsal_wc', 'كأس العالم للفوتسال', 'FIFA Futsal World Cup', 'world', 'world', 1, ['2016']),
        tr('copa_futsal', 'كوبا أمريكا للفوتسال', 'Copa America de Futsal', 'continental', 'south_america', 3),
      ],
    },
  },
  Uruguay: {
    football: {
      stadiums: [st('ملعب سنتيناريو', 'Estadio Centenario', 'مونتيفيديو', 60235)],
      trophies: [
        tr('world_cup', 'كأس العالم', 'FIFA World Cup', 'world', 'world', 2, ['1930', '1950']),
        tr('copa_america', 'كوبا أمريكا', 'Copa America', 'continental', 'south_america', 15),
        tr('olympics', 'الألعاب الأولمبية', 'Olympic Games', 'olympic', 'world', 2, ['1924', '1928']),
      ],
    },
  },
  Germany: {
    football: {
      stadiums: [
        st('الملعب الأولمبي ببرلين', 'Olympiastadion Berlin', 'برلين', 74475, true),
        st('ملعب أليانز أرينا', 'Allianz Arena', 'ميونخ', 75024, false),
      ],
      trophies: [
        tr('world_cup', 'كأس العالم', 'FIFA World Cup', 'world', 'world', 4, ['1954', '1974', '1990', '2014']),
        tr('euro', 'بطولة أمم أوروبا', 'UEFA Euro', 'continental', 'europe', 3, ['1972', '1980', '1996']),
      ],
    },
    basketball: {
      stadiums: [st('صالة لانكسيس أرينا', 'Lanxess Arena', 'كولونيا', 19500)],
      trophies: [
        tr('fiba_wc', 'بطولة العالم للسلة', 'FIBA World Cup', 'world', 'world', 1, ['2023']),
        tr('eurobasket', 'يوروباسكت', 'FIBA EuroBasket', 'continental', 'europe', 1, ['1993']),
      ],
    },
    handball: {
      stadiums: [st('صالة لانكسيس أرينا', 'Lanxess Arena', 'كولونيا', 19500)],
      trophies: [
        tr('ihf_wc', 'بطولة العالم لليد', 'IHF World Championship', 'world', 'world', 3, ['1938', '1978', '2007']),
        tr('ehf_euro', 'بطولة أوروبا لليد', 'EHF Euro', 'continental', 'europe', 2, ['2004', '2016']),
      ],
    },
  },
  Italy: {
    football: {
      stadiums: [
        st('ملعب الأولمبيكو', 'Stadio Olimpico', 'روما', 70634, true),
        st('ملعب سان سيرو', 'San Siro', 'ميلانو', 75817, false),
      ],
      trophies: [
        tr('world_cup', 'كأس العالم', 'FIFA World Cup', 'world', 'world', 4, ['1934', '1938', '1982', '2006']),
        tr('euro', 'بطولة أمم أوروبا', 'UEFA Euro', 'continental', 'europe', 2, ['1968', '2020']),
      ],
    },
    volleyball: {
      stadiums: [st('بالازو ديلو سبورت روما', 'Palazzo dello Sport', 'روما', 11200)],
      trophies: [
        tr('fivb_wc', 'بطولة العالم للطائرة', 'FIVB World Championship', 'world', 'world', 4, ['1990', '1994', '1998', '2022']),
        tr('cev_euro', 'بطولة أوروبا للطائرة', 'CEV EuroVolley', 'continental', 'europe', 7),
      ],
    },
    futsal: {
      stadiums: [st('بالا لوتوماتيكا', 'Palalottomatica', 'روما', 11200)],
      trophies: [tr('uefa_futsal', 'يورو الفوتسال', 'UEFA Futsal Euro', 'continental', 'europe', 2, ['2003', '2014'])],
    },
  },
  France: {
    football: {
      stadiums: [st('ملعب فرنسا (ستاد دو فرانس)', 'Stade de France', 'سان دوني', 80698)],
      trophies: [
        tr('world_cup', 'كأس العالم', 'FIFA World Cup', 'world', 'world', 2, ['1998', '2018']),
        tr('euro', 'بطولة أمم أوروبا', 'UEFA Euro', 'continental', 'europe', 2, ['1984', '2000']),
        tr('nations', 'دوري الأمم الأوروبية', 'UEFA Nations League', 'continental', 'europe', 1, ['2021']),
      ],
    },
    basketball: {
      stadiums: [st('أكور أرينا بيرسي', 'Accor Arena', 'باريس', 15609)],
      trophies: [tr('eurobasket', 'يوروباسكت', 'FIBA EuroBasket', 'continental', 'europe', 1, ['2013'])],
    },
    handball: {
      stadiums: [st('أكور أرينا بيرسي', 'Accor Arena', 'باريس', 15609)],
      trophies: [
        tr('ihf_wc', 'بطولة العالم لليد', 'IHF World Championship', 'world', 'world', 6, ['1995', '2001', '2009', '2011', '2015', '2017']),
        tr('olympics', 'الألعاب الأولمبية', 'Olympic Games', 'olympic', 'world', 3, ['2008', '2012', '2020']),
        tr('ehf_euro', 'بطولة أوروبا لليد', 'EHF Euro', 'continental', 'europe', 4, ['2006', '2010', '2014', '2024']),
      ],
    },
    volleyball: {
      stadiums: [st('صالة ساوث باريس أرينا', 'South Paris Arena', 'باريس', 12000)],
      trophies: [
        tr('olympics', 'الألعاب الأولمبية', 'Olympic Games', 'olympic', 'world', 2, ['2020', '2024']),
        tr('cev_euro', 'بطولة أوروبا للطائرة', 'CEV EuroVolley', 'continental', 'europe', 1, ['2015']),
      ],
    },
  },
  Spain: {
    football: {
      stadiums: [
        st('ملعب سانتياغو برنابيو', 'Santiago Bernabeu', 'مدريد', 78297, true),
        st('ملعب لا كارتوخا', 'Estadio de La Cartuja', 'إشبيلية', 57619, false),
      ],
      trophies: [
        tr('world_cup', 'كأس العالم', 'FIFA World Cup', 'world', 'world', 1, ['2010']),
        tr('euro', 'بطولة أمم أوروبا', 'UEFA Euro', 'continental', 'europe', 4, ['1964', '2008', '2012', '2024']),
        tr('nations', 'دوري الأمم الأوروبية', 'UEFA Nations League', 'continental', 'europe', 1, ['2023']),
      ],
    },
    basketball: {
      stadiums: [st('ويزينك سنتر مدريد', 'WiZink Center', 'مدريد', 15000)],
      trophies: [
        tr('fiba_wc', 'بطولة العالم للسلة', 'FIBA World Cup', 'world', 'world', 2, ['2006', '2019']),
        tr('eurobasket', 'يوروباسكت', 'FIBA EuroBasket', 'continental', 'europe', 4, ['2009', '2011', '2015', '2022']),
      ],
    },
    handball: {
      stadiums: [st('ويزينك سنتر مدريد', 'WiZink Center', 'مدريد', 15000)],
      trophies: [
        tr('ihf_wc', 'بطولة العالم لليد', 'IHF World Championship', 'world', 'world', 2, ['2005', '2013']),
        tr('ehf_euro', 'بطولة أوروبا لليد', 'EHF Euro', 'continental', 'europe', 2, ['2018', '2020']),
      ],
    },
    futsal: {
      stadiums: [st('بالاسيو دي ديبورتيس', 'Palacio de Deportes', 'مدريد', 15000)],
      trophies: [
        tr('fifa_futsal_wc', 'كأس العالم للفوتسال', 'FIFA Futsal World Cup', 'world', 'world', 2, ['2000', '2004']),
        tr('uefa_futsal', 'يورو الفوتسال', 'UEFA Futsal Euro', 'continental', 'europe', 7),
      ],
    },
  },
  England: {
    football: {
      stadiums: [st('ملعب ويمبلي', 'Wembley Stadium', 'لندن', 90000)],
      trophies: [
        tr('world_cup', 'كأس العالم', 'FIFA World Cup', 'world', 'world', 1, ['1966']),
      ],
    },
  },
  Portugal: {
    football: {
      stadiums: [st('ملعب النور (دا لوز)', 'Estadio da Luz', 'لشبونة', 64642)],
      trophies: [
        tr('euro', 'بطولة أمم أوروبا', 'UEFA Euro', 'continental', 'europe', 1, ['2016']),
        tr('nations', 'دوري الأمم الأوروبية', 'UEFA Nations League', 'continental', 'europe', 1, ['2019']),
      ],
    },
    futsal: {
      stadiums: [st('ألتيس أرينا لشبونة', 'MEO Arena Lisbon', 'لشبونة', 20000)],
      trophies: [
        tr('fifa_futsal_wc', 'كأس العالم للفوتسال', 'FIFA Futsal World Cup', 'world', 'world', 1, ['2021']),
        tr('uefa_futsal', 'يورو الفوتسال', 'UEFA Futsal Euro', 'continental', 'europe', 2, ['2018', '2022']),
      ],
    },
  },
  Netherlands: {
    football: {
      stadiums: [st('ملعب يوهان كرويف أرينا', 'Johan Cruyff Arena', 'أمستردام', 55865)],
      trophies: [tr('euro', 'بطولة أمم أوروبا', 'UEFA Euro', 'continental', 'europe', 1, ['1988'])],
    },
  },
  Denmark: {
    football: {
      stadiums: [st('ملعب باركن', 'Parken Stadium', 'كوبنهاغن', 38065)],
      trophies: [tr('euro', 'بطولة أمم أوروبا', 'UEFA Euro', 'continental', 'europe', 1, ['1992'])],
    },
    handball: {
      stadiums: [st('جيسكي بنك بوكسن', 'Jyske Bank Boxen', 'هيرنينغ', 15000)],
      trophies: [
        tr('ihf_wc', 'بطولة العالم لليد', 'IHF World Championship', 'world', 'world', 4, ['2019', '2021', '2023', '2025']),
        tr('olympics', 'الألعاب الأولمبية', 'Olympic Games', 'olympic', 'world', 2, ['2016', '2024']),
        tr('ehf_euro', 'بطولة أوروبا لليد', 'EHF Euro', 'continental', 'europe', 2, ['2008', '2012']),
      ],
    },
  },
  Sweden: {
    football: {
      stadiums: [st('ستروبيري أرينا (فريندز أرينا)', 'Strawberry Arena', 'ستوكهولم', 50653)],
    },
    handball: {
      stadiums: [st('تيلي2 أرينا ستوكهولم', 'Tele2 Arena', 'ستوكهولم', 22000)],
      trophies: [
        tr('ihf_wc', 'بطولة العالم لليد', 'IHF World Championship', 'world', 'world', 4, ['1954', '1958', '1990', '1999']),
        tr('ehf_euro', 'بطولة أوروبا لليد', 'EHF Euro', 'continental', 'europe', 5, ['1994', '1998', '2000', '2002', '2022']),
      ],
    },
  },
  Croatia: {
    football: {
      stadiums: [st('ملعب ماكسيمير', 'Stadion Maksimir', 'زغرب', 24851)],
    },
    handball: {
      stadiums: [st('أرينا زغرب', 'Arena Zagreb', 'زغرب', 15200)],
      trophies: [
        tr('ihf_wc', 'بطولة العالم لليد', 'IHF World Championship', 'world', 'world', 1, ['2003']),
        tr('olympics', 'الألعاب الأولمبية', 'Olympic Games', 'olympic', 'world', 2, ['1996', '2004']),
      ],
    },
  },
  Poland: {
    football: {
      stadiums: [st('الملعب الوطني وارسو', 'PGE Narodowy', 'وارسو', 58580)],
    },
    volleyball: {
      stadiums: [st('صالة سبوديك كاتوفيتسه', 'Spodek Arena', 'كاتوفيتسه', 11036)],
      trophies: [
        tr('fivb_wc', 'بطولة العالم للطائرة', 'FIVB World Championship', 'world', 'world', 3, ['1974', '2014', '2018']),
        tr('cev_euro', 'بطولة أوروبا للطائرة', 'CEV EuroVolley', 'continental', 'europe', 2, ['2009', '2023']),
      ],
    },
  },
  Serbia: {
    football: {
      stadiums: [st('ملعب رايكو ميتيتش', 'Rajko Mitic Stadium', 'بلغراد', 51755)],
    },
    basketball: {
      stadiums: [st('شتارك أرينا بلغراد', 'Belgrade Arena', 'بلغراد', 18386)],
      trophies: [
        tr('fiba_wc', 'بطولة العالم للسلة', 'FIBA World Cup', 'world', 'world', 5),
        tr('eurobasket', 'يوروباسكت', 'FIBA EuroBasket', 'continental', 'europe', 8),
      ],
    },
    volleyball: {
      stadiums: [st('شتارك أرينا بلغراد', 'Belgrade Arena', 'بلغراد', 18386)],
      trophies: [tr('cev_euro', 'بطولة أوروبا للطائرة', 'CEV EuroVolley', 'continental', 'europe', 3)],
    },
  },
  Greece: {
    football: {
      stadiums: [st('الملعب الأولمبي بأثينا', 'Athens Olympic Stadium', 'أثينا', 69618)],
      trophies: [tr('euro', 'بطولة أمم أوروبا', 'UEFA Euro', 'continental', 'europe', 1, ['2004'])],
    },
    basketball: {
      stadiums: [st('صالة أواكا الأولمبية', 'OAKA Indoor Hall', 'أثينا', 18300)],
      trophies: [tr('eurobasket', 'يوروباسكت', 'FIBA EuroBasket', 'continental', 'europe', 2, ['1987', '2005'])],
    },
  },
  Russia: {
    football: {
      stadiums: [st('ملعب لوجنيكي', 'Luzhniki Stadium', 'موسكو', 81000)],
      trophies: [tr('euro', 'بطولة أمم أوروبا', 'UEFA Euro', 'continental', 'europe', 1, ['1960'])],
    },
    basketball: {
      stadiums: [st('صالة في تي بي أرينا', 'VTB Arena', 'موسكو', 12273)],
      trophies: [
        tr('fiba_wc', 'بطولة العالم للسلة', 'FIBA World Cup', 'world', 'world', 3),
        tr('eurobasket', 'يوروباسكت', 'FIBA EuroBasket', 'continental', 'europe', 15),
      ],
    },
    volleyball: {
      stadiums: [st('دينامو فوليبول أرينا', 'Dynamo Volleyball Arena', 'موسكو', 3500)],
      trophies: [
        tr('fivb_wc', 'بطولة العالم للطائرة', 'FIVB World Championship', 'world', 'world', 6),
        tr('cev_euro', 'بطولة أوروبا للطائرة', 'CEV EuroVolley', 'continental', 'europe', 14),
      ],
    },
  },
  'United States': {
    football: {
      stadiums: [st('ملعب ميتلايف', 'MetLife Stadium', 'نيوجيرسي', 82500)],
      trophies: [tr('gold_cup', 'الكأس الذهبية (CONCACAF)', 'CONCACAF Gold Cup', 'continental', 'north_america', 7)],
    },
    basketball: {
      stadiums: [st('تي-موبايل أرينا لاس فيغاس', 'T-Mobile Arena', 'لاس فيغاس', 20000)],
      trophies: [
        tr('olympics', 'الألعاب الأولمبية', 'Olympic Games', 'olympic', 'world', 17),
        tr('fiba_wc', 'بطولة العالم للسلة', 'FIBA World Cup', 'world', 'world', 5),
        tr('americup', 'بطولة أميريكاباسكت', 'FIBA AmeriCup', 'continental', 'north_america', 7),
      ],
    },
    volleyball: {
      stadiums: [st('صالة هوندا سنتر', 'Honda Center', 'آناهايم', 18336)],
      trophies: [
        tr('olympics', 'الألعاب الأولمبية', 'Olympic Games', 'olympic', 'world', 3, ['1984', '1988', '2008']),
        tr('fivb_wc', 'بطولة العالم للطائرة', 'FIVB World Championship', 'world', 'world', 1, ['1986']),
      ],
    },
  },
  Mexico: {
    football: {
      stadiums: [st('ملعب أزتيكا', 'Estadio Azteca', 'مكسيكو سيتي', 87523)],
      trophies: [
        tr('gold_cup', 'الكأس الذهبية (CONCACAF)', 'CONCACAF Gold Cup', 'continental', 'north_america', 12),
        tr('olympics', 'الألعاب الأولمبية', 'Olympic Games', 'olympic', 'world', 1, ['2012']),
      ],
    },
  },
  'Saudi Arabia': {
    football: {
      stadiums: [
        st('مدينة الملك عبد الله الرياضية (الجوهرة)', 'King Abdullah Sports City', 'جدة', 62345, true),
        st('ملعب الملك فهد الدولي', 'King Fahd International Stadium', 'الرياض', 58398, false),
      ],
      trophies: [tr('asian_cup', 'كأس آسيا', 'AFC Asian Cup', 'continental', 'asia', 3, ['1984', '1988', '1996'])],
    },
  },
  Qatar: {
    football: {
      stadiums: [
        st('ملعب لوسيل', 'Lusail Stadium', 'لوسيل', 88966, true),
        st('ملعب البيت', 'Al Bayt Stadium', 'الخور', 68895, false),
      ],
      trophies: [tr('asian_cup', 'كأس آسيا', 'AFC Asian Cup', 'continental', 'asia', 2, ['2019', '2023'])],
    },
    handball: {
      stadiums: [st('صالة لوسيل متعددة الاستخدامات', 'Lusail Sports Arena', 'لوسيل', 15300)],
      trophies: [tr('asian_hb', 'بطولة آسيا لكرة اليد', 'Asian Handball Championship', 'continental', 'asia', 6)],
    },
  },
  Japan: {
    football: {
      stadiums: [st('ملعب سايتاما 2002', 'Saitama Stadium 2002', 'سايتاما', 63700)],
      trophies: [tr('asian_cup', 'كأس آسيا', 'AFC Asian Cup', 'continental', 'asia', 4, ['1992', '2000', '2004', '2011'])],
    },
    volleyball: {
      stadiums: [st('صالة أرياكي أرينا', 'Ariake Arena', 'طوكيو', 15000)],
      trophies: [
        tr('olympics', 'الألعاب الأولمبية', 'Olympic Games', 'olympic', 'world', 1, ['1972']),
        tr('asian_vb', 'بطولة آسيا للكرة الطائرة', 'Asian Volleyball Championship', 'continental', 'asia', 10),
      ],
    },
  },
  'South Korea': {
    football: {
      stadiums: [st('ملعب كأس العالم بسيول', 'Seoul World Cup Stadium', 'سيول', 66704)],
      trophies: [tr('asian_cup', 'كأس آسيا', 'AFC Asian Cup', 'continental', 'asia', 2, ['1956', '1960'])],
    },
    handball: {
      stadiums: [st('صالة إسكيه هاندبول أرينا', 'SK Olympic Handball Gymnasium', 'سيول', 5003)],
      trophies: [tr('asian_hb', 'بطولة آسيا لكرة اليد', 'Asian Handball Championship', 'continental', 'asia', 9)],
    },
  },
  Iran: {
    football: {
      stadiums: [st('ملعب آزادي', 'Azadi Stadium', 'طهران', 78116)],
      trophies: [tr('asian_cup', 'كأس آسيا', 'AFC Asian Cup', 'continental', 'asia', 3, ['1968', '1972', '1976'])],
    },
    futsal: {
      stadiums: [st('صالة آزادي الداخلية', 'Azadi Indoor Stadium', 'طهران', 12000)],
      trophies: [tr('afc_futsal', 'كأس آسيا للفوتسال', 'AFC Futsal Asian Cup', 'continental', 'asia', 13)],
    },
  },
  Iraq: {
    football: {
      stadiums: [st('ملعب البصرة الدولي', 'Basra International Stadium', 'البصرة', 65227)],
      trophies: [tr('asian_cup', 'كأس آسيا', 'AFC Asian Cup', 'continental', 'asia', 1, ['2007'])],
    },
  },
  Australia: {
    football: {
      stadiums: [st('ملعب أستراليا (أكور)', 'Stadium Australia', 'سيدني', 82500)],
      trophies: [
        tr('asian_cup', 'كأس آسيا', 'AFC Asian Cup', 'continental', 'asia', 1, ['2015']),
        tr('ofc_cup', 'كأس أوقيانوسيا للأمم', 'OFC Nations Cup', 'continental', 'oceania', 4, ['1980', '1996', '2000', '2004']),
      ],
    },
    basketball: {
      stadiums: [st('رود لافر أرينا', 'Rod Laver Arena', 'ملبورن', 14820)],
      trophies: [tr('fiba_asia', 'كأس آسيا للسلة', 'FIBA Asia Cup', 'continental', 'asia', 2, ['2017', '2022'])],
    },
  },
  'New Zealand': {
    football: {
      stadiums: [st('ملعب إيدن بارك', 'Eden Park', 'أوكلاند', 50000)],
      trophies: [tr('ofc_cup', 'كأس أوقيانوسيا للأمم', 'OFC Nations Cup', 'continental', 'oceania', 6)],
    },
  },
  'United Arab Emirates': {
    football: {
      stadiums: [st('مدينة زايد الرياضية', 'Zayed Sports City Stadium', 'أبوظبي', 45000)],
      trophies: [tr('gulf_cup', 'كأس الخليج العربي', 'Arabian Gulf Cup', 'regional', 'asia', 2, ['2007', '2013'])],
    },
  },
  Kuwait: {
    football: {
      stadiums: [st('استاد جابر الأحمد الدولي', 'Jaber Al-Ahmad International Stadium', 'مدينة الكويت', 60000)],
      trophies: [tr('asian_cup', 'كأس آسيا', 'AFC Asian Cup', 'continental', 'asia', 1, ['1980'])],
    },
  },
  Colombia: {
    football: {
      stadiums: [st('ملعب متروبوليتانو', 'Estadio Metropolitano Roberto Melendez', 'بارانكيا', 46692)],
      trophies: [tr('copa_america', 'كوبا أمريكا', 'Copa America', 'continental', 'south_america', 1, ['2001'])],
    },
  },
  Chile: {
    football: {
      stadiums: [st('الملعب الوطني بسانتياغو', 'Estadio Nacional Julio Martinez', 'سانتياغو', 48665)],
      trophies: [tr('copa_america', 'كوبا أمريكا', 'Copa America', 'continental', 'south_america', 2, ['2015', '2016'])],
    },
  },
};

function buildDefaultProfile(
  meta: CountryMeta,
  continentKey: ContinentKey,
  sport: WorldNationSportId,
  curated?: Partial<WorldNationSportProfile>,
  override?: WorldNationSportProfile
): WorldNationSportProfile {
  if (override) {
    return {
      recognized: override.recognized !== false,
      federationNameAr:
        override.federationNameAr ||
        curated?.federationNameAr ||
        FEDERATION_AR_BY_SPORT[continentKey][sport],
      stadiums: Array.isArray(override.stadiums) ? override.stadiums : [],
      trophies: Array.isArray(override.trophies) ? override.trophies : [],
    };
  }
  const defaultStadium =
    sport === 'football'
      ? [st(`الملعب الوطني لـ ${meta.nameAr}`, `${meta.canonical} National Stadium`, meta.nameAr)]
      : [st(`القاعة الرياضية الوطنية (${meta.nameAr})`, `${meta.canonical} National Arena`, meta.nameAr)];

  return {
    recognized: curated?.recognized !== false,
    federationNameAr:
      curated?.federationNameAr || FEDERATION_AR_BY_SPORT[continentKey][sport],
    stadiums: curated?.stadiums?.length ? curated.stadiums : defaultStadium,
    trophies: curated?.trophies || [],
  };
}

export function getWorldNationsCatalog(
  overrides: Record<string, WorldNationOverride> = {},
  teams: Team[] = []
): WorldNationRecord[] {
  const linkedByCanonical = new Map<string, string[]>();
  const logoByCanonical = new Map<string, string>();
  for (const t of teams) {
    const pure = isPureCountryEntityName(t.nameAr, t.nameLatin);
    if (!pure) continue;
    const arr = linkedByCanonical.get(pure.canonical) || [];
    arr.push(t.id);
    linkedByCanonical.set(pure.canonical, arr);
    if (t.logoUrl && !logoByCanonical.has(pure.canonical)) {
      logoByCanonical.set(pure.canonical, t.logoUrl);
    }
  }

  return COUNTRY_CATALOG.map((meta) => {
    const continentKey = federationToContinentKey(meta.federation) || 'africa';
    const contMeta = CONTINENT_META[continentKey];
    const override = overrides[meta.canonical];
    const curated = CURATED_NATIONS_DATA[meta.canonical] || {};

    const bySport = {} as Record<WorldNationSportId, WorldNationSportProfile>;
    for (const sp of WORLD_NATION_SPORTS) {
      bySport[sp.id] = buildDefaultProfile(
        meta,
        continentKey,
        sp.id,
        curated[sp.id],
        override?.bySport?.[sp.id]
      );
    }

    return {
      canonical: meta.canonical,
      nameAr: override?.nameAr || meta.nameAr,
      nameLatin: override?.nameLatin || meta.canonical,
      code: meta.code,
      continentKey,
      continentNameAr: contMeta.nameAr,
      flagUrl: override?.customFlagUrl || makeCountryFlagDataUrl(meta.canonical),
      emojiFlag: meta.flag,
      bySport,
      linkedTeamIds: linkedByCanonical.get(meta.canonical) || [],
    };
  }).sort((a, b) => a.nameAr.localeCompare(b.nameAr, 'ar'));
}
