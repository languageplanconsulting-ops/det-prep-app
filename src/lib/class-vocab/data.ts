/**
 * Vocabulary P'Doy teaches in the Fast Track course, each group tied to the
 * lesson it comes from, so the writing/speaking screens can say
 * "use this word — it's in lesson X" instead of showing a word with no home.
 *
 * Source: the study sheets attached to each lesson (course_lesson_downloads).
 * Words are the sheet's own; Thai glosses are cleaned up where the PDF text was
 * broken or the gloss was off. Do not add words that are not on a sheet.
 *
 * `scripts/verify-class-vocab.ts` checks every lesson id against the live course
 * and that real practice prompts get sensible suggestions. Run it after editing.
 */

export type ClassVocabTask = "write" | "speak" | "photo";

export type ClassLessonKey =
  | "photo-grammar"
  | "speak-patterns"
  | "speak-8-topics"
  | "essay-basics"
  | "essay-opinion"
  | "essay-descriptive"
  | "essay-culture-social"
  | "essay-community"
  | "essay-abroad-favorite-history"
  | "essay-global-health-personal"
  | "essay-storytelling"
  | "followup-phrases";

export type ClassLesson = {
  /** course_lessons.id — what /course/[slug]?lesson= expects. */
  id: string;
  /** Chapter and title exactly as the course page shows them, so a student can also find it by eye. */
  chapter: string;
  title: string;
};

export const CLASS_COURSE_PATH = "/course/duolingo-fast-track";

const ESSAY_CHAPTER = "Write 50 words (short essays)";
const SPEAK_CHAPTER = "Speaking (1-3 minutes)";

export const CLASS_LESSONS: Record<ClassLessonKey, ClassLesson> = {
  "photo-grammar": {
    id: "cb3bca18-2b2a-4cbb-8b82-e1bebe249231",
    chapter: "Writing about a photo",
    title: "ปูพื้นฐานแกรมม่าร์",
  },
  "speak-patterns": {
    id: "f2ab95cf-dbd5-4b36-90dd-7e59f18b8f68",
    chapter: SPEAK_CHAPTER,
    title: "เทคนิคการพูดแบบในหัวข้อต่างๆ ในโจทย์ Read then speak (1นาที30)",
  },
  "speak-8-topics": {
    id: "8f09d26e-8f78-4cd0-be76-48dccd8a3664",
    chapter: SPEAK_CHAPTER,
    title: "8 หัวข้อที่ออกบ่อยสุดพร้อมแตกศัพท์ + idea (part 1)",
  },
  "essay-basics": {
    id: "64571d9a-baca-48a9-98ae-ad15731d21f6",
    chapter: ESSAY_CHAPTER,
    title: "พื้นฐานการเขียนโจทย์ 5 นาทีระดับ B2-C1",
  },
  "essay-opinion": {
    id: "28b179a8-29c7-4548-bf4c-6fd6bda77b9b",
    chapter: ESSAY_CHAPTER,
    title: "การเขียนโจทย์แบบที่ 2 (opinion essay)",
  },
  "essay-descriptive": {
    id: "e5f890eb-a564-4e89-811a-684b69a6bc34",
    chapter: ESSAY_CHAPTER,
    title: "การเขียนโจทย์แบบที่ 3 Descriptive Essay + useful vocab",
  },
  "essay-culture-social": {
    id: "ad030288-ba6d-4e42-b343-ea25a6efb30e",
    chapter: ESSAY_CHAPTER,
    title: "เพิ่มคำศัพท์สำหรับพูด เขียน 130+ (culture + social media)",
  },
  "essay-community": {
    id: "f71500b7-696c-418b-8e0d-b2968c5b9306",
    chapter: ESSAY_CHAPTER,
    title: "เพิ่มคำศัพท์ idea เกี่ยวกับ Community",
  },
  "essay-abroad-favorite-history": {
    id: "40f5e9a7-2fcc-4b9b-bba7-f0ccd5d20a97",
    chapter: ESSAY_CHAPTER,
    title: "เพิ่มคำศัพท์ หมวด study abroad, favorite object, historic events",
  },
  "essay-global-health-personal": {
    id: "cf0bbbee-b3a1-4d2f-b510-22fab0ed6cd6",
    chapter: ESSAY_CHAPTER,
    title: "เพิ่มคำศัพท์และ Idea เรื่อง Globalization, health, personal development",
  },
  "essay-storytelling": {
    id: "93c1ece0-855d-46a9-9031-0be7c570dcb6",
    chapter: ESSAY_CHAPTER,
    title: "เพิ่มคำศัพท์และ idea โจทย์ที่ต้องเล่าเรื่อง (storytelling)",
  },
  "followup-phrases": {
    id: "227dda19-7688-47f3-b98f-6219df111908",
    chapter: "การตอบ follow-up response (writing) 3 minutes",
    title: "เทคนิค, pattern, vocabulary ที่ต้องจำ",
  },
};

export type ClassWord = {
  w: string;
  th: string;
  /** Extra spellings that count as "used it", for words the automatic matcher can't derive. */
  also?: string[];
};

export type ClassVocabSet = {
  id: string;
  lesson: ClassLessonKey;
  icon: string;
  topicTh: string;
  /** Which tasks this group suits. The first one is where it ranks highest. */
  tasks: ClassVocabTask[];
  /** The prompt is about this topic. */
  strong: RegExp;
  /** Related — breaks ties, and is enough on its own when nothing matches strongly. */
  weak?: RegExp;
  words: ClassWord[];
};

export const CLASS_VOCAB_SETS: ClassVocabSet[] = [
  // ── Speaking · 8 หัวข้อที่ออกบ่อยสุด ─────────────────────────────────────
  {
    id: "speak-family",
    lesson: "speak-8-topics",
    icon: "👨‍👩‍👧",
    topicTh: "ครอบครัว",
    tasks: ["speak", "write"],
    strong: /\b(famil(y|ies)|parents?|household|chores?|loved ones|gender|marriage)\b/i,
    weak: /\b(child(ren)?|teenagers?|home)\b/i,
    words: [
      { w: "shared responsibilities", th: "ความรับผิดชอบที่แบ่งกัน" },
      { w: "household chores", th: "งานบ้าน" },
      { w: "gender equality", th: "ความเท่าเทียมทางเพศ" },
      { w: "societal norms", th: "บรรทัดฐานของสังคม" },
      { w: "balanced", th: "สมดุล" },
      { w: "work full-time jobs", th: "ทำงานเต็มเวลา", also: ["full-time job", "full time job"] },
    ],
  },
  {
    id: "speak-business",
    lesson: "speak-8-topics",
    icon: "💼",
    topicTh: "ธุรกิจ",
    tasks: ["speak", "write"],
    strong: /\b(business(es)?|compan(y|ies)|start-?ups?|customers?|entrepreneurs?|advertis\w+)\b/i,
    weak: /\b(success|brands?)\b/i,
    words: [
      { w: "stay competitive", th: "แข่งขันได้อยู่เสมอ" },
      { w: "competitive edge", th: "ข้อได้เปรียบในการแข่งขัน" },
      { w: "innovation", th: "นวัตกรรม", also: ["innovate", "innovative"] },
      { w: "meet customer needs", th: "ตอบโจทย์ลูกค้า", also: ["customer needs"] },
      { w: "customer satisfaction", th: "ความพึงพอใจของลูกค้า" },
      { w: "groundbreaking", th: "ล้ำหน้า พลิกวงการ" },
      { w: "long-term success", th: "ความสำเร็จระยะยาว" },
      { w: "thrive", th: "เติบโต ไปได้ดี" },
    ],
  },
  {
    id: "speak-education",
    lesson: "speak-8-topics",
    icon: "🎓",
    topicTh: "การศึกษา",
    tasks: ["speak", "write"],
    strong:
      /\b(schools?|education|classrooms?|teachers?|universit(y|ies)|college|homework|curriculum|exams?|subject|study|studying|studied)\b/i,
    weak: /\b(students?|learn(ing|ed)?)\b/i,
    words: [
      { w: "enhance learning experiences", th: "ทำให้การเรียนรู้ดีขึ้น", also: ["enhance learning", "learning experience"] },
      { w: "access to information", th: "การเข้าถึงข้อมูล" },
      { w: "personalized instruction", th: "การสอนที่ปรับตามแต่ละคน" },
      { w: "student engagement", th: "การมีส่วนร่วมของนักเรียน" },
      { w: "academic performance", th: "ผลการเรียน" },
      { w: "educational outcomes", th: "ผลลัพธ์ทางการศึกษา" },
      { w: "vital", th: "จำเป็นมาก (= important)" },
    ],
  },
  {
    id: "speak-work",
    lesson: "speak-8-topics",
    icon: "🏠",
    topicTh: "การทำงาน / Work from home",
    tasks: ["speak", "write"],
    strong: /\b(work(ing)? from home|remote work|work week|career|jobs?|employees?|workplace|office|dream job)\b/i,
    weak: /\b(work(ing)?|rest|busy|balance)\b/i,
    words: [
      { w: "work-life balance", th: "สมดุลงานกับชีวิต", also: ["work life balance"] },
      { w: "offer flexibility", th: "ให้ความยืดหยุ่น", also: ["flexibility", "flexible"] },
      { w: "increase productivity", th: "ทำงานได้มากขึ้น", also: ["productivity", "productive"] },
      { w: "isolation", th: "ความโดดเดี่ยว", also: ["isolated"] },
      { w: "social interactions", th: "การพบปะผู้คน" },
      { w: "cause distractions", th: "ทำให้เสียสมาธิ", also: ["distraction", "distractions", "distracted"] },
      { w: "focus better", th: "มีสมาธิมากขึ้น" },
    ],
  },
  {
    id: "speak-hobbies",
    lesson: "speak-8-topics",
    icon: "🎨",
    topicTh: "งานอดิเรก",
    tasks: ["speak", "write"],
    strong: /\b(hobb(y|ies)|free time|leisure|music|art|creativ\w+|skill you would like|stress)\b/i,
    weak: /\b(enjoy|relax|interests?|games?)\b/i,
    words: [
      { w: "stress relief", th: "การคลายเครียด", also: ["relieve stress"] },
      { w: "mental well-being", th: "สุขภาพใจที่ดี", also: ["mental wellbeing"] },
      { w: "personal growth", th: "การพัฒนาตัวเอง" },
      { w: "develop new skills", th: "พัฒนาทักษะใหม่" },
      { w: "pursue interests", th: "ทำสิ่งที่ตัวเองสนใจ", also: ["pursue my interests", "pursue their interests"] },
      { w: "enhance creativity", th: "เสริมความคิดสร้างสรรค์" },
      { w: "cognitive abilities", th: "ความสามารถด้านการคิด" },
    ],
  },
  {
    id: "speak-travel",
    lesson: "speak-8-topics",
    icon: "✈️",
    topicTh: "การเดินทาง",
    tasks: ["speak", "write"],
    strong: /\b(travel\w*|trips?|tourism|tourists?|flights?|air travel|abroad|vacations?)\b/i,
    weak: /\b(visit(ed|or)?|countr(y|ies))\b/i,
    words: [
      { w: "distant destinations", th: "จุดหมายที่อยู่ไกล", also: ["distant destination"] },
      { w: "reachable", th: "ไปถึงได้" },
      { w: "explore the world", th: "ออกสำรวจโลก" },
      { w: "cultural exchange", th: "การแลกเปลี่ยนวัฒนธรรม" },
      { w: "facilitate", th: "ช่วยให้เกิดขึ้นง่าย" },
      { w: "play a crucial role in", th: "มีบทบาทสำคัญใน" },
      { w: "global understanding", th: "ความเข้าใจกันทั่วโลก" },
    ],
  },
  {
    id: "speak-health",
    lesson: "speak-8-topics",
    icon: "🥗",
    topicTh: "สุขภาพ (บทพูด)",
    tasks: ["speak", "write"],
    strong:
      /\b(health\w*|diet|exercise|fast food|junk food|physical education|stay active|fitness|obesity|smoking)\b/i,
    weak: /\b(sports?|food|sleep|physical)\b/i,
    words: [
      { w: "promote healthier lifestyles", th: "ส่งเสริมการใช้ชีวิตที่ดีต่อสุขภาพ", also: ["healthier lifestyle", "healthy lifestyle"] },
      { w: "public health campaigns", th: "แคมเปญด้านสุขภาพ" },
      { w: "raise awareness about", th: "สร้างความตระหนักเรื่อง" },
      { w: "prevent diseases", th: "ป้องกันโรค" },
      { w: "physical activity", th: "กิจกรรมทางกาย" },
      { w: "public infrastructure", th: "โครงสร้างพื้นฐานสาธารณะ (เช่น สวน ทางจักรยาน)" },
      { w: "invest in", th: "ลงทุนกับ" },
    ],
  },
  {
    id: "speak-environment",
    lesson: "speak-8-topics",
    icon: "🌱",
    topicTh: "สิ่งแวดล้อม (บทพูด)",
    tasks: ["speak", "write"],
    strong:
      /\b((?:the|our|natural) environment|environmental\w*|recycl\w+|plastic|pollution|climate|planet|renewable|clean energy|endangered|waste|fast fashion|bottled water|private cars?|public transport\w*)\b/i,
    weak: /\b(nature|animals?|wildlife)\b/i,
    words: [
      { w: "conserve natural resources", th: "อนุรักษ์ทรัพยากรธรรมชาติ", also: ["natural resources"] },
      { w: "reduce waste", th: "ลดขยะ" },
      { w: "carbon footprint", th: "ปริมาณคาร์บอนที่เราปล่อย", also: ["carbon footprints"] },
      { w: "energy consumption", th: "การใช้พลังงาน" },
      { w: "energy conservation", th: "การประหยัดพลังงาน" },
      { w: "environmental sustainability", th: "ความยั่งยืนของสิ่งแวดล้อม" },
      { w: "a simple yet effective way", th: "วิธีที่ง่ายแต่ได้ผล", also: ["simple yet effective"] },
    ],
  },
  {
    id: "speak-global-food",
    lesson: "speak-8-topics",
    icon: "🍣",
    topicTh: "Globalization / อาหารนานาชาติ",
    tasks: ["speak", "write"],
    strong: /\b(globali[sz]ation|cuisine|eating out|restaurants?|cook(ing|ed)?|dish(es)?|meals?)\b/i,
    weak: /\b(food|connected)\b/i,
    words: [
      { w: "a wide variety of", th: "หลากหลายมาก" },
      { w: "international cuisines", th: "อาหารนานาชาติ", also: ["international cuisine"] },
      { w: "readily available", th: "หาได้ง่าย" },
      { w: "broaden", th: "ทำให้กว้างขึ้น" },
      { w: "culinary experiences", th: "ประสบการณ์ด้านอาหาร" },
      { w: "diverse flavors", th: "รสชาติที่หลากหลาย" },
      { w: "eating habits", th: "นิสัยการกิน" },
    ],
  },
  {
    id: "speak-culture",
    lesson: "speak-8-topics",
    icon: "🏮",
    topicTh: "วัฒนธรรม (บทพูด)",
    tasks: ["speak", "write"],
    strong: /\b(cultur\w+|traditions?|traditional (?:festivals?|food|dish(?:es)?|cultures?|music|dress)|festivals?|celebrat\w+|heritage|historical buildings|holiday|customs)\b/i,
    weak: /\b(history|arts?|languages?)\b/i,
    words: [
      { w: "cultural identity", th: "อัตลักษณ์ทางวัฒนธรรม" },
      { w: "preserve traditional cultures", th: "อนุรักษ์วัฒนธรรมดั้งเดิม", also: ["preserve traditional culture", "preserve our culture"] },
      { w: "heritage", th: "มรดกทางวัฒนธรรม" },
      { w: "unique characteristics", th: "ลักษณะเฉพาะตัว" },
      { w: "cultural festivals", th: "เทศกาลทางวัฒนธรรม" },
      { w: "foster diversity", th: "ส่งเสริมความหลากหลาย" },
      { w: "future generations", th: "คนรุ่นต่อไป" },
    ],
  },
  {
    id: "speak-media",
    lesson: "speak-8-topics",
    icon: "📱",
    topicTh: "สื่อ / ข่าว",
    tasks: ["speak", "write"],
    strong: /\b(social media|news|media|celebrit(y|ies)|tv|television|reality tv|smartphones?)\b/i,
    weak: /\b(online|internet|information|advertis\w+|apps?)\b/i,
    words: [
      { w: "reach a wide audience", th: "เข้าถึงคนจำนวนมาก", also: ["wide audience", "wider audience"] },
      { w: "public opinion", th: "ความคิดเห็นของสังคม" },
      { w: "shape perceptions", th: "กำหนดมุมมองของคน" },
      { w: "drive social movements", th: "ขับเคลื่อนการเคลื่อนไหวทางสังคม", also: ["social movement", "social movements"] },
      { w: "breaking news", th: "ข่าวด่วน" },
      { w: "rapidly", th: "อย่างรวดเร็ว" },
      { w: "have a powerful impact on", th: "มีผลอย่างมากต่อ", also: ["powerful impact"] },
    ],
  },
  {
    id: "speak-shopping",
    lesson: "speak-8-topics",
    icon: "🛒",
    topicTh: "ช้อปปิ้งออนไลน์",
    tasks: ["speak", "write"],
    strong: /\b(shop(ping)?|purchase|bought|buy(ing)?|stores?|e-?commerce|consumers?|fashion)\b/i,
    weak: /\b(products?|clothes)\b/i,
    words: [
      { w: "convenience", th: "ความสะดวก", also: ["convenient"] },
      { w: "from the comfort of their homes", th: "ได้จากที่บ้าน", also: ["from the comfort of my home", "from the comfort of our homes", "comfort of my own home"] },
      { w: "a wide range of products", th: "สินค้าหลากหลาย", also: ["a wide range of"] },
      { w: "delivered to your doorstep", th: "ส่งถึงหน้าบ้าน", also: ["delivered to my doorstep", "to my doorstep"] },
      { w: "retail experience", th: "ประสบการณ์การซื้อของ" },
      { w: "physical stores", th: "ร้านที่มีหน้าร้าน", also: ["physical store"] },
    ],
  },

  // ── Speaking 1–3 min · คำบรรยาย ─────────────────────────────────────────
  {
    id: "speak-situations",
    lesson: "speak-patterns",
    icon: "🌪️",
    topicTh: "บรรยายสถานการณ์",
    tasks: ["speak"],
    strong: /\b(challenge\w*|difficult|unexpected|overcome|overcame|mistake|problem|did not go as planned|arriving late|failure)\b/i,
    weak: /\b(time when|a time|experience)\b/i,
    words: [
      { w: "challenging", th: "ยาก ท้าทาย" },
      { w: "frustrating", th: "น่าหงุดหงิด", also: ["frustrated"] },
      { w: "stressful", th: "เครียด" },
      { w: "unpredictable", th: "คาดเดาไม่ได้" },
      { w: "complicated", th: "ซับซ้อน" },
      { w: "urgent", th: "เร่งด่วน" },
      { w: "promising", th: "มีแววดี" },
    ],
  },
  {
    id: "speak-feelings",
    lesson: "speak-patterns",
    icon: "😊",
    topicTh: "บอกความรู้สึก",
    tasks: ["speak"],
    strong: /\b(feel|felt|feelings?|happy|memorable|remember well|always remember|moved you)\b/i,
    weak: /\b(a day|react)\b/i,
    words: [
      { w: "over the moon", th: "ดีใจสุดๆ" },
      { w: "satisfied", th: "พอใจ" },
      { w: "impressed", th: "ประทับใจ" },
      { w: "content", th: "พอใจ สงบใจ" },
      { w: "anxious", th: "กังวล" },
      { w: "frustrated", th: "หงุดหงิด" },
    ],
  },
  {
    id: "speak-people",
    lesson: "speak-patterns",
    icon: "👤",
    topicTh: "บรรยายนิสัยคน",
    tasks: ["speak"],
    strong:
      /\b(person|teacher who|close friend|friends?|family member|member of your family|role models?|classmate|coworker|qualities)\b/i,
    weak: /\b(people|someone|who)\b/i,
    words: [
      { w: "generous", th: "ใจกว้าง" },
      { w: "determined", th: "มุ่งมั่น" },
      { w: "reliable", th: "ไว้ใจได้" },
      { w: "humble", th: "ถ่อมตน" },
      { w: "patient", th: "อดทน" },
      { w: "creative", th: "สร้างสรรค์" },
      { w: "kind", th: "ใจดี" },
    ],
  },
  {
    id: "speak-places",
    lesson: "speak-patterns",
    icon: "🏞️",
    topicTh: "บรรยายสถานที่",
    tasks: ["speak"],
    strong:
      /\b(place|hometown|town|cit(y|ies)|countryside|outdoor|mountains?|sea|cafe|restaurant|library|where did you go)\b/i,
    weak: /\b(live|visit|home)\b/i,
    words: [
      { w: "picturesque", th: "สวยเหมือนภาพวาด" },
      { w: "bustling", th: "คึกคัก" },
      { w: "serene", th: "เงียบสงบ" },
      { w: "majestic", th: "ยิ่งใหญ่อลังการ" },
      { w: "remote", th: "ห่างไกล" },
      { w: "vibrant", th: "มีชีวิตชีวา" },
      { w: "crowded", th: "คนเยอะ แออัด" },
    ],
  },
  {
    id: "speak-objects",
    lesson: "speak-patterns",
    icon: "📦",
    topicTh: "บรรยายสิ่งของ",
    tasks: ["speak"],
    strong: /\b(object|device|app|gadget|phone|purchase|last thing you bought|invention)\b/i,
    weak: /\b(technolog\w+)\b/i,
    words: [
      { w: "versatile", th: "ใช้ได้หลากหลาย" },
      { w: "durable", th: "ทนทาน" },
      { w: "functional", th: "ใช้งานได้ดี" },
      { w: "sleek", th: "เพรียวเรียบหรู" },
      { w: "compact", th: "กะทัดรัด" },
      { w: "lightweight", th: "น้ำหนักเบา" },
      { w: "innovative", th: "ล้ำสมัย" },
    ],
  },

  // ── Short essays · 130+ ─────────────────────────────────────────────────
  {
    id: "essay-culture",
    lesson: "essay-culture-social",
    icon: "🏮",
    topicTh: "วัฒนธรรม (บทเขียน)",
    tasks: ["write", "speak"],
    strong: /\b(cultur\w+|traditions?|traditional (?:festivals?|food|dish(?:es)?|cultures?|music|dress)|festivals?|celebrat\w+|heritage|historical buildings|dish)\b/i,
    weak: /\b(countr(y|ies)|arts?|food)\b/i,
    words: [
      { w: "hold crucial cultural significance", th: "มีความสำคัญทางวัฒนธรรมมาก", also: ["cultural significance"] },
      { w: "represent the essence of", th: "สะท้อนแก่นแท้ของ" },
      { w: "showcase", th: "โชว์ให้เห็น" },
      { w: "be symbolic of", th: "เป็นสัญลักษณ์ของ", also: ["symbolic of"] },
      { w: "serve as", th: "ทำหน้าที่เป็น" },
      { w: "vibrant culture", th: "วัฒนธรรมที่มีชีวิตชีวา" },
      { w: "economic hardship", th: "ความยากลำบากทางเศรษฐกิจ" },
    ],
  },
  {
    id: "essay-social-media",
    lesson: "essay-culture-social",
    icon: "📱",
    topicTh: "โซเชียลมีเดีย",
    tasks: ["write", "speak"],
    strong: /\b(social media|privacy|personal information|our data|isolated|smartphones?|news|connected world|tracking apps?)\b/i,
    weak: /\b(online|internet|technolog\w+|influence)\b/i,
    words: [
      { w: "profound and far-reaching", th: "ลึกซึ้งและส่งผลเป็นวงกว้าง", also: ["profound", "far-reaching"] },
      { w: "revolutionize", th: "พลิกโฉม" },
      { w: "geographical barriers", th: "ข้อจำกัดด้านระยะทาง" },
      { w: "promote social change", th: "ผลักดันให้สังคมเปลี่ยน" },
      { w: "give rise to", th: "ทำให้เกิด (ปัญหา)" },
      { w: "cyberbullying", th: "การบูลลี่ในเน็ต" },
      { w: "misinformation", th: "ข่าวปลอม ข้อมูลผิดๆ" },
      { w: "detrimental", th: "เป็นผลเสีย" },
    ],
  },
  {
    id: "essay-travel",
    lesson: "essay-culture-social",
    icon: "🧳",
    topicTh: "ท่องเที่ยว / ประสบการณ์",
    tasks: ["write", "speak"],
    strong: /\b(travel\w*|trips?|vacations?|tourism|holiday|go next year)\b/i,
    weak: /\b(experience|visit(ed|or)?|gap year)\b/i,
    words: [
      { w: "embark on", th: "เริ่มออกเดินทาง" },
      { w: "immerse myself in", th: "พาตัวเองเข้าไปซึมซับ", also: ["immerse"] },
      { w: "invaluable life lesson", th: "บทเรียนชีวิตที่มีค่ามาก", also: ["invaluable life lessons", "invaluable lesson", "invaluable lessons"] },
      { w: "at my own pace", th: "ตามจังหวะของตัวเอง" },
      { w: "spontaneous moments", th: "ช่วงเวลาที่ไม่ได้วางแผนไว้", also: ["spontaneous"] },
      { w: "solo trip", th: "ทริปคนเดียว" },
      { w: "appreciate", th: "เห็นคุณค่า" },
      { w: "picturesque", th: "สวยเหมือนภาพวาด" },
    ],
  },
  {
    id: "essay-environment",
    lesson: "essay-culture-social",
    icon: "🌍",
    topicTh: "สิ่งแวดล้อม (บทเขียน)",
    tasks: ["write", "speak"],
    strong:
      /\b((?:the|our|natural) environment|environmental\w*|recycl\w+|plastic|pollution|climate|planet|renewable|clean energy|endangered|waste|fast fashion|bottled water|private cars?|public transport\w*|zoos?)\b/i,
    weak: /\b(nature|animals?|wildlife)\b/i,
    words: [
      { w: "cannot be disregarded", th: "มองข้ามไม่ได้" },
      { w: "natural habitats", th: "ถิ่นที่อยู่ตามธรรมชาติ", also: ["natural habitat"] },
      { w: "climate change", th: "การเปลี่ยนแปลงสภาพอากาศ" },
      { w: "shared responsibility", th: "ความรับผิดชอบร่วมกัน" },
      { w: "collective action", th: "การลงมือทำร่วมกัน" },
      { w: "sustainable practices", th: "แนวทางที่ยั่งยืน", also: ["sustainable"] },
      { w: "individual actions", th: "การลงมือทำของแต่ละคน" },
      { w: "at all levels of society", th: "ในทุกระดับของสังคม", also: ["all levels of society"] },
    ],
  },
  {
    id: "essay-community",
    lesson: "essay-community",
    icon: "🤝",
    topicTh: "ชุมชน / จิตอาสา",
    tasks: ["write", "speak"],
    strong: /\b(volunteer\w*|communit(y|ies)|helped someone|charity|give back|acts of kindness)\b/i,
    weak: /\b(society|people live together|help)\b/i,
    words: [
      { w: "contribute to the community", th: "ทำประโยชน์ให้ชุมชน", also: ["contribute to my community", "contribute to your community", "contribute to our community"] },
      { w: "foster a sense of community", th: "สร้างความรู้สึกเป็นชุมชนเดียวกัน", also: ["sense of community"] },
      { w: "diverse backgrounds", th: "พื้นเพที่หลากหลาย" },
      { w: "address community needs", th: "ช่วยแก้สิ่งที่ชุมชนต้องการ" },
      { w: "fill gaps", th: "เติมส่วนที่ขาด", also: ["fill the gap", "fill the gaps", "fill a gap"] },
      { w: "the needy", th: "คนที่ขาดแคลน" },
      { w: "transferable skills", th: "ทักษะที่เอาไปใช้ที่อื่นได้" },
      { w: "enrich my life experiences", th: "เติมเต็มประสบการณ์ชีวิต", also: ["enrich"] },
    ],
  },
  {
    id: "essay-study-abroad",
    lesson: "essay-abroad-favorite-history",
    icon: "🎒",
    topicTh: "เรียนต่อ / อยู่ต่างประเทศ",
    tasks: ["write", "speak"],
    strong: /\b(abroad|another country|second language|foreign language|new language|gap year)\b/i,
    weak: /\b(universit(y|ies)|languages?|cultures?)\b/i,
    words: [
      { w: "immerse myself in", th: "พาตัวเองเข้าไปอยู่ใน (วัฒนธรรม)", also: ["immerse"] },
      { w: "gain a broader worldview", th: "เปิดโลกทัศน์ให้กว้างขึ้น", also: ["broader worldview"] },
      { w: "a strong asset in the job market", th: "จุดแข็งในตลาดงาน", also: ["strong asset", "job market"] },
      { w: "adaptability", th: "ความสามารถในการปรับตัว" },
      { w: "independence", th: "การพึ่งพาตัวเอง" },
      { w: "global perspective", th: "มุมมองระดับโลก" },
      { w: "tuition fees", th: "ค่าเล่าเรียน" },
      { w: "host country", th: "ประเทศที่ไปอยู่" },
    ],
  },
  {
    id: "essay-favorite",
    lesson: "essay-abroad-favorite-history",
    icon: "📖",
    topicTh: "หนัง หนังสือ คนหรือสิ่งที่ชอบ",
    tasks: ["write", "speak"],
    strong: /\b(books?|movies?|films?|songs?|music|story|influenced you|inspired?|great influence|performance|favou?rite)\b/i,
    weak: /\b(person|teacher|show|read(ing)?)\b/i,
    words: [
      { w: "a source of inspiration", th: "แหล่งแรงบันดาลใจ", also: ["source of inspiration"] },
      { w: "impart valuable lessons", th: "ให้บทเรียนที่มีค่า", also: ["valuable lesson", "valuable lessons"] },
      { w: "resilience", th: "ความเข้มแข็ง ล้มแล้วลุกได้", also: ["resilient"] },
      { w: "genuine", th: "จริงใจ แท้จริง" },
      { w: "bond", th: "สายสัมพันธ์" },
      { w: "storytelling", th: "การเล่าเรื่อง" },
      { w: "spark a sense of", th: "จุดประกายความรู้สึก" },
      { w: "challenging times", th: "ช่วงเวลาที่ยากลำบาก" },
    ],
  },
  {
    id: "essay-history",
    lesson: "essay-abroad-favorite-history",
    icon: "🏛️",
    topicTh: "เหตุการณ์สำคัญ / การเมือง",
    tasks: ["write", "speak"],
    strong: /\b(histor(y|ic|ical)|past events?|election|politic\w+|democracy)\b/i,
    weak: /\b(governments?|countr(y|ies)|society|tax)\b/i,
    words: [
      { w: "address issues", th: "จัดการกับปัญหา", also: ["address these issues", "address the issue"] },
      { w: "represent people's interests", th: "เป็นตัวแทนผลประโยชน์ของประชาชน" },
      { w: "inequality", th: "ความเหลื่อมล้ำ" },
      { w: "radical reform", th: "การปฏิรูปครั้งใหญ่" },
      { w: "a positive sign", th: "สัญญาณที่ดี", also: ["positive sign"] },
      { w: "challenges facing the country", th: "ความท้าทายที่ประเทศเจอ" },
      { w: "victory", th: "ชัยชนะ" },
    ],
  },
  {
    id: "essay-health",
    lesson: "essay-global-health-personal",
    icon: "💪",
    topicTh: "สุขภาพ (บทเขียน)",
    tasks: ["write", "speak"],
    strong:
      /\b(health\w*|diet|exercise|fast food|junk food|physical education|stay active|stress|fitness|pets?)\b/i,
    weak: /\b(sports?|food|sleep|happier|physical|cooking at home)\b/i,
    words: [
      { w: "live a healthy lifestyle", th: "ใช้ชีวิตแบบดูแลสุขภาพ", also: ["healthy lifestyle"] },
      { w: "reduce the risk of", th: "ลดความเสี่ยงของ", also: ["reduce my risk of", "reduce your risk of"] },
      { w: "chronic diseases", th: "โรคเรื้อรัง", also: ["chronic disease"] },
      { w: "reduce stress levels", th: "ลดความเครียด", also: ["stress levels"] },
      { w: "uplift my mood", th: "ทำให้อารมณ์ดีขึ้น", also: ["uplift", "improve my mood"] },
      { w: "physically, mentally, and emotionally", th: "ทั้งกาย ใจ และอารมณ์", also: ["physically and mentally"] },
      { w: "make small changes", th: "เริ่มเปลี่ยนทีละนิด" },
      { w: "stay committed", th: "ทำต่อเนื่องไม่เลิก" },
    ],
  },
  {
    id: "essay-globalization",
    lesson: "essay-global-health-personal",
    icon: "🌐",
    topicTh: "Globalization",
    tasks: ["write", "speak"],
    strong: /\b(globali[sz]ation|connected world|being connected|cultural diversity|different cultures|international)\b/i,
    weak: /\b(tourism|trade|econom\w+|another country)\b/i,
    words: [
      { w: "interconnectedness", th: "ความเชื่อมโยงถึงกัน", also: ["interconnected"] },
      { w: "economic growth", th: "การเติบโตทางเศรษฐกิจ" },
      { w: "economic inequality", th: "ความเหลื่อมล้ำทางเศรษฐกิจ" },
      { w: "promote cultural exchange", th: "ส่งเสริมการแลกเปลี่ยนวัฒนธรรม", also: ["cultural exchange"] },
      { w: "mutual understanding", th: "ความเข้าใจซึ่งกันและกัน" },
      { w: "arise from", th: "เกิดจาก" },
      { w: "harness the potential of", th: "ดึงศักยภาพมาใช้", also: ["harness"] },
      { w: "prosperous", th: "เจริญรุ่งเรือง" },
    ],
  },
  {
    id: "essay-sports",
    lesson: "essay-global-health-personal",
    icon: "⚽",
    topicTh: "กีฬา / ทีมเวิร์ก / พัฒนาตัวเอง",
    tasks: ["write", "speak"],
    strong:
      /\b(sports?|team\w*|goals?|responsibility|personal development|success|lifelong|keep learning|extreme sports|part-time job|group project)\b/i,
    weak: /\b(skills?|physical education|future|achieve\w*)\b/i,
    words: [
      { w: "play a crucial role in", th: "มีบทบาทสำคัญใน" },
      { w: "instill discipline", th: "ปลูกฝังวินัย", also: ["instilling discipline"] },
      { w: "perseverance", th: "ความพยายามไม่ย่อท้อ" },
      { w: "set goals", th: "ตั้งเป้าหมาย", also: ["set a goal"] },
      { w: "handle pressure", th: "รับมือกับแรงกดดัน" },
      { w: "enhance self-confidence", th: "เพิ่มความมั่นใจ", also: ["self-confidence"] },
      { w: "camaraderie", th: "มิตรภาพในทีม" },
      { w: "rely on", th: "พึ่งพา" },
    ],
  },
  {
    id: "essay-storytelling",
    lesson: "essay-storytelling",
    icon: "🔥",
    topicTh: "เล่าเรื่อง / เอาชนะความกลัว",
    tasks: ["write", "speak"],
    strong:
      /\b(overcome|overcame|a time (when|you|something)|challenge you|difficult challenge|afraid|fear|always remember|failure|mistake|unexpected|go as planned)\b/i,
    weak: /\b(memorable|experience|learn from)\b/i,
    words: [
      { w: "work up the courage", th: "รวบรวมความกล้า", also: ["worked up the courage"] },
      { w: "take small steps", th: "ค่อยๆ เริ่มทีละก้าว", also: ["took small steps", "small steps"] },
      { w: "get used to", th: "เริ่มชินกับ", also: ["got used to"] },
      { w: "be held back by", th: "ถูกฉุดรั้งไว้โดย", also: ["held back by", "held me back", "hold me back"] },
      { w: "overcome my fear", th: "เอาชนะความกลัว", also: ["overcame my fear"] },
      { w: "feel a rush of adrenaline", th: "ตื่นเต้นจนอะดรีนาลีนหลั่ง", also: ["rush of adrenaline"] },
      { w: "be capable of", th: "มีความสามารถที่จะ", also: ["capable of"] },
      { w: "set my mind to", th: "ตั้งใจแน่วแน่" },
    ],
  },
  {
    id: "essay-tech-edu",
    lesson: "essay-basics",
    icon: "💻",
    topicTh: "เทคโนโลยี / เรียนออนไลน์",
    tasks: ["write", "speak"],
    strong:
      /\b(online learning|learning online|learn(ing)? online|studied online|online or classroom|technolog\w+|artificial intelligence|invention|e-books?|cryptocurrency|cashless|video games?|space exploration|exploring space)\b/i,
    weak: /\b(online|digital|classroom|apps?|smartphones?|universit(y|ies)|screen|future of work|jobs will change)\b/i,
    words: [
      { w: "technological advancement", th: "ความก้าวหน้าทางเทคโนโลยี", also: ["technological advancements"] },
      { w: "greater flexibility", th: "ยืดหยุ่นมากขึ้น", also: ["more flexibility"] },
      { w: "cost-effective", th: "คุ้มค่าเงิน", also: ["cost effective"] },
      { w: "a viable option", th: "ทางเลือกที่ใช้ได้จริง", also: ["viable option"] },
      { w: "gain insight into", th: "เข้าใจลึกขึ้นเกี่ยวกับ", also: ["gain insights into"] },
      { w: "be well-suited to", th: "เหมาะกับ", also: ["well-suited to", "well suited to"] },
      { w: "utilize", th: "ใช้ให้เกิดประโยชน์" },
      { w: "a sense of accomplishment", th: "ความภูมิใจที่ทำสำเร็จ", also: ["sense of accomplishment"] },
    ],
  },
  {
    id: "essay-society",
    lesson: "essay-opinion",
    icon: "⚖️",
    topicTh: "สังคม / ให้ความเห็น",
    tasks: ["write"],
    strong: /\b(society|inequality|equality|free for everyone)\b/i,
    weak: /\b(governments?|ban(ned)?|compulsory|mandatory|legal|required to|be allowed)\b/i,
    words: [
      { w: "does not necessarily", th: "ไม่จำเป็นว่าจะ", also: ["not necessarily"] },
      { w: "detrimental consequences", th: "ผลเสีย" },
      { w: "in this day and age", th: "ในยุคนี้" },
      { w: "beneficial for", th: "เป็นประโยชน์ต่อ" },
      { w: "it is up to each individual to", th: "ขึ้นอยู่กับแต่ละคนว่าจะ", also: ["up to each individual", "it is up to each"] },
      { w: "this does not mean that", th: "ไม่ได้แปลว่า", also: ["does not mean that"] },
      { w: "solve inequality", th: "แก้ปัญหาความเหลื่อมล้ำ" },
      { w: "create social change", th: "สร้างความเปลี่ยนแปลงให้สังคม", also: ["social change"] },
    ],
  },
  {
    id: "essay-place",
    lesson: "essay-descriptive",
    icon: "🏖️",
    topicTh: "บรรยายสถานที่ / ความทรงจำ",
    tasks: ["write"],
    strong: /\b(place|hometown|countryside|city|cities|trip you will always remember|living in)\b/i,
    weak: /\b(live|visit|memory)\b/i,
    words: [
      { w: "be located in", th: "ตั้งอยู่ใน", also: ["is located", "is situated"] },
      { w: "evoke a sense of", th: "ปลุกความรู้สึก", also: ["evoke"] },
      { w: "nostalgia", th: "ความคิดถึงอดีต", also: ["nostalgic"] },
      { w: "contentment", th: "ความอิ่มใจ" },
      { w: "gratitude for", th: "ความรู้สึกขอบคุณต่อ", also: ["grateful for"] },
      { w: "serene", th: "เงียบสงบ" },
      { w: "used to", th: "เคย (used to + V.1)" },
    ],
  },
  {
    id: "essay-life-event",
    lesson: "essay-descriptive",
    icon: "🌟",
    topicTh: "เหตุการณ์ที่เปลี่ยนชีวิต",
    tasks: ["write", "speak"],
    strong:
      /\b(gap year|goal you|recent goal|in ten years|next five years|skill you would like|something new you have learned|a trip you will)\b/i,
    weak: /\b(goals?|skills?|achieve\w*|remember)\b/i,
    words: [
      { w: "step out of my comfort zone", th: "ออกจาก comfort zone", also: ["stepped out of my comfort zone", "comfort zone"] },
      { w: "push my boundaries", th: "ผลักดันตัวเองให้ไกลขึ้น", also: ["pushed my boundaries"] },
      { w: "open my eyes to the world", th: "เปิดโลกของฉัน", also: ["opened my eyes"] },
      { w: "boost my self-confidence", th: "เพิ่มความมั่นใจ", also: ["self-confidence", "boosted my confidence", "boost my confidence"] },
      { w: "develop a better understanding of", th: "เข้าใจมากขึ้นเกี่ยวกับ", also: ["better understanding of"] },
      { w: "align with", th: "สอดคล้องกับ", also: ["aligns with"] },
      { w: "teach me the value of", th: "สอนให้เห็นคุณค่าของ", also: ["taught me the value of"] },
    ],
  },
  {
    id: "essay-people",
    lesson: "essay-descriptive",
    icon: "👤",
    topicTh: "บรรยายคน",
    tasks: ["write"],
    strong: /\b(person|influenced you|celebrit(y|ies)|role models?|friends?)\b/i,
    weak: /\b(people|someone|parents?)\b/i,
    words: [
      { w: "compassionate", th: "มีเมตตา เห็นใจคนอื่น" },
      { w: "charismatic", th: "มีเสน่ห์" },
      { w: "diligent", th: "ขยันหมั่นเพียร" },
      { w: "empathetic", th: "เข้าใจความรู้สึกคนอื่น" },
      { w: "resourceful", th: "แก้ปัญหาเก่ง" },
      { w: "supportive", th: "คอยสนับสนุน" },
      { w: "trustworthy", th: "เชื่อถือได้" },
      { w: "optimistic", th: "มองโลกในแง่ดี" },
    ],
  },
  {
    id: "essay-food",
    lesson: "essay-descriptive",
    icon: "🍜",
    topicTh: "บรรยายอาหาร",
    tasks: ["write", "speak"],
    strong: /\b(food|dish(es)?|meals?|cook(ing|ed)?|eating out|restaurants?|cafe)\b/i,
    weak: /\b(eat|diet)\b/i,
    words: [
      { w: "aromatic", th: "หอมกรุ่น" },
      { w: "flavorful", th: "รสชาติเข้มข้น", also: ["flavourful"] },
      { w: "savory", th: "รสเค็มกลมกล่อม", also: ["savoury"] },
      { w: "crispy", th: "กรอบ" },
      { w: "tender", th: "นุ่ม" },
      { w: "creamy", th: "เนียนนุ่ม" },
      { w: "zesty", th: "สดชื่น จี๊ดจ๊าด" },
    ],
  },

  // ── Photo ────────────────────────────────────────────────────────────────
  {
    id: "photo-people",
    lesson: "photo-grammar",
    icon: "👥",
    topicTh: "บรรยายคนในภาพ",
    tasks: ["photo"],
    strong:
      /\b(people|persons?|m[ae]n|wom[ae]n|child(ren)?|kids?|boys?|girls?|mother|father|family|friends?|students?|players?|workers?|vendors?|couple|crowd|baby|chef|waiter|baker|barista|farmer|teacher|doctor|nurse|musician|firefighter|tourists?|travell?ers?|commuters?|volunteers?)\b/i,
    words: [
      { w: "approachable", th: "ดูเป็นมิตร เข้าถึงง่าย" },
      { w: "elegant", th: "สง่างาม" },
      { w: "lively", th: "มีชีวิตชีวา" },
      { w: "kind-hearted", th: "ใจดี" },
      { w: "light-hearted", th: "ร่าเริง" },
      { w: "nurturing", th: "เอาใจใส่ ดูแล" },
      { w: "optimistic", th: "มองโลกในแง่ดี" },
      { w: "persistent", th: "มุ่งมั่นไม่ลดละ" },
    ],
  },
  {
    id: "photo-nature",
    lesson: "photo-grammar",
    icon: "🏞️",
    topicTh: "บรรยายธรรมชาติในภาพ",
    tasks: ["photo"],
    strong:
      /\b(nature|natural|landscape|scenic|outdoors?|beach|sea|ocean|mountains?|forest|river|lake|waterfall|animals?|birds?|garden|flowers?|trees?|park|field|sunset|snow)\b/i,
    words: [
      { w: "breathtaking", th: "สวยจนแทบลืมหายใจ" },
      { w: "scenic", th: "วิวสวย" },
      { w: "stunning", th: "สวยตะลึง" },
      { w: "picturesque", th: "สวยเหมือนภาพวาด" },
      { w: "exotic", th: "แปลกตา" },
      { w: "unique", th: "มีเอกลักษณ์" },
      { w: "wild", th: "เป็นธรรมชาติดิบๆ" },
    ],
  },
  {
    id: "photo-city",
    lesson: "photo-grammar",
    icon: "🏙️",
    topicTh: "บรรยายเมืองในภาพ",
    tasks: ["photo"],
    strong:
      /\b(cit(y|ies)|street|urban|markets?|shops?|stores?|buildings?|traffic|station|bridge|temple|cafe|restaurant|airport|office|kitchen|classroom|library|bus|train|cars?)\b/i,
    words: [
      { w: "vibrant", th: "มีชีวิตชีวา คึกคัก" },
      { w: "fast-paced", th: "ชีวิตเร่งรีบ" },
      { w: "crowded", th: "คนเยอะ แออัด" },
      { w: "historic", th: "มีประวัติศาสตร์" },
      { w: "modern", th: "ทันสมัย" },
      { w: "traffic-congested", th: "รถติด" },
      { w: "skyscraper", th: "ตึกระฟ้า", also: ["skyscrapers"] },
    ],
  },
  {
    id: "photo-objects",
    lesson: "essay-descriptive",
    icon: "📦",
    topicTh: "บรรยายสิ่งของในภาพ",
    tasks: ["photo"],
    strong: /\b(objects?|items?|products?|tools?|toys?|furniture|bags?|books?|phones?|laptops?|computers?|cups?|vases?|chairs?|bicycles?|cameras?)\b/i,
    words: [
      { w: "antique", th: "โบราณ" },
      { w: "compact", th: "กะทัดรัด" },
      { w: "durable", th: "ทนทาน" },
      { w: "sturdy", th: "แข็งแรง" },
      { w: "portable", th: "พกพาได้" },
      { w: "stylish", th: "มีสไตล์" },
      { w: "practical", th: "ใช้งานได้จริง" },
      { w: "versatile", th: "ใช้ได้หลายอย่าง" },
    ],
  },
];

/**
 * Shown when the prompt matches no topic, and to round out an answer — phrases
 * the sheets call "ใช้กันตาย" / "important phrases that will increase your scores".
 */
export const CLASS_VOCAB_FALLBACK: Record<ClassVocabTask, ClassVocabSet> = {
  write: {
    id: "fallback-essay",
    lesson: "essay-culture-social",
    icon: "🛟",
    topicTh: "คำใช้ได้ทุกโจทย์",
    tasks: ["write"],
    strong: /$^/,
    words: [
      { w: "drawback", th: "ข้อเสีย" },
      { w: "foster", th: "ส่งเสริม พัฒนา" },
      { w: "enable someone to", th: "ทำให้ (ใคร) สามารถ", also: ["enable", "enables"] },
      { w: "pose challenges", th: "ก่อให้เกิดปัญหา" },
      { w: "lead to", th: "นำไปสู่" },
      { w: "address issues", th: "แก้ปัญหา", also: ["address the issue", "address these issues"] },
      { w: "crucial", th: "สำคัญมาก (= important)" },
      { w: "optimal", th: "ดีที่สุด (= best)" },
    ],
  },
  speak: {
    id: "fallback-speak",
    lesson: "followup-phrases",
    icon: "🛟",
    topicTh: "วลีใช้ได้ทุกโจทย์",
    tasks: ["speak"],
    strong: /$^/,
    words: [
      { w: "be worth it", th: "คุ้มค่า", also: ["worth it"] },
      { w: "take advantage of", th: "ใช้ประโยชน์จาก" },
      { w: "keep in mind", th: "จำไว้ว่า" },
      { w: "figure out", th: "คิดออก หาทางออก" },
      { w: "come up with", th: "คิด (ไอเดีย) ขึ้นมา", also: ["came up with"] },
      { w: "get along with", th: "เข้ากันได้กับ" },
      { w: "deal with", th: "จัดการกับ", also: ["dealt with"] },
      { w: "pay off", th: "ให้ผลตอบแทนที่ดี", also: ["paid off"] },
    ],
  },
  photo: {
    id: "fallback-photo",
    lesson: "photo-grammar",
    icon: "🛟",
    topicTh: "คำใช้ได้เกือบทุกภาพ",
    tasks: ["photo"],
    strong: /$^/,
    words: [
      { w: "vibrant", th: "มีชีวิตชีวา" },
      { w: "stunning", th: "สวยตะลึง" },
      { w: "lively", th: "คึกคัก มีชีวิตชีวา" },
      { w: "elegant", th: "สง่างาม" },
      { w: "unique", th: "มีเอกลักษณ์" },
      { w: "picturesque", th: "สวยเหมือนภาพวาด" },
    ],
  },
};
