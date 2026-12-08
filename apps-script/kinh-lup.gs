// Google Apps Script cho web Kính Lúp — một Web app làm 4 việc:
//   1. doc-request: khách gửi yêu cầu bổ sung hồ sơ → gửi thông báo về NOTIFY_EMAIL
//   2. access:      người chơi nhập đúng mã → ghi lượt truy cập vào tab của sản phẩm ("Thời gian chơi - P1"…), trả về tiến trình đã lưu
//   3. progress:    lưu tiến trình chơi theo mã (trang đang chơi + các ô đã chọn + đồng hồ chơi) để mở lại trên thiết bị khác
//   4. result:      người chơi phá xong vụ án → ghi hàng "Hoàn thành vụ án" kèm thời gian chơi vào cùng tab của sản phẩm,
//                   trả về nhanh hơn bao nhiêu % số nhóm
// và mỗi ngày gửi email thống kê lượt truy cập 24 giờ qua (hàm guiThongKe, chạy theo trigger).
//
// Cách dựng (một lần):
//   a. Tạo một Google Sheet mới (vd. "Kính Lúp – Truy cập") → Tiện ích mở rộng → Apps Script → dán toàn bộ file này → Lưu.
//   b. Chọn hàm caiDat → Chạy → cấp quyền (gửi email, sửa trang tính). Hàm tạo lịch gửi thống kê lúc 8 giờ sáng,
//      lịch tự đặt tên tab mới thành "Thời gian chơi - P(n+1)" (khiThemTab), và chuyển trang tính "Truy cập" cũ, nếu có,
//      thành tab "Thời gian chơi - P1". Tab cũ tên "P1", "P2"… (bản trước) tự được đổi tên, giữ nguyên dữ liệu.
//   c. Triển khai → Tùy chọn triển khai mới → Ứng dụng web (Thực thi với tư cách: Tôi; Người có quyền truy cập: Bất kỳ ai)
//      → chép URL /exec vào appsScriptUrl trong src/lib/backend.js.
//   Sửa file này về sau: Triển khai → Quản lý các lần triển khai → sửa → Phiên bản mới (giữ nguyên URL).
//
// Chuyển sang tài khoản Google khác mà vẫn giữ dữ liệu cũ (Sheet cũ không bị sửa hay xoá):
//   1. Tài khoản mới: tạo Google Sheet trống → dán file này vào Apps Script → chạy caiDat → triển khai Ứng dụng web
//      → chép URL /exec mới vào appsScriptUrl trong src/lib/backend.js và đưa web lên lại.
//      Từ lúc này mọi lượt truy cập, tiến trình, kết quả đều ghi vào Sheet mới.
//   2. Tài khoản cũ: dán file này vào Apps Script của Sheet cũ → Lưu (không cần triển khai lại) → chạy xuatTienTrinh:
//      tiến trình chơi (lưu trong Thuộc tính tập lệnh, không nằm trên Sheet) được chép ra tab "Sao lưu tiến trình".
//      Sau đó chia sẻ Sheet cũ cho tài khoản mới (Người xem là đủ).
//   3. Tài khoản mới: điền ID Sheet cũ vào OLD_SPREADSHEET_ID (đoạn giữa /d/ và /edit trong đường dẫn) → chạy chuyenDuLieuCu:
//      chép mọi hàng của các tab "Thời gian chơi - P…" và tiến trình đã sao lưu sang Sheet mới. Chạy lại nhiều lần
//      cũng không bị trùng hàng; tiến trình đã có ở Sheet mới (người chơi tiếp sau khi chuyển) được giữ nguyên.

const NOTIFY_EMAIL = 'kinhlupbg@gmail.com'
const TIME_ZONE = 'Asia/Ho_Chi_Minh'
// Chỉ dùng khi chuyển dữ liệu từ Sheet của tài khoản cũ (hàm chuyenDuLieuCu)
const OLD_SPREADSHEET_ID = ''
const PROGRESS_BACKUP_SHEET = 'Sao lưu tiến trình'
const PROGRESS_PREFIX = 'tien-trinh:'
const LEGACY_LOG_SHEET = 'Truy cập'
// Mỗi sản phẩm một tab "Thời gian chơi - P1", "Thời gian chơi - P2"…: mỗi lần nhập mã ghi một hàng (4 cột đầu),
// mỗi lượt phá xong vụ án ghi thêm một hàng "Hoàn thành vụ án" kèm Lượt chơi + Thời gian chơi
const SHEET_PREFIX = 'Thời gian chơi - '
const SHEET_NAME = /^Thời gian chơi - P(\d+)$/
const LOG_HEADER = [
  'Thời gian',
  'Mã truy cập',
  'Vị trí truy cập',
  'Trang đang chơi',
  'Lượt chơi',
  'Thời gian chơi (phút)',
  'Thời gian chơi (giây)',
  'Tính vào thống kê',
]
const FINISHED_PAGE = 'Hoàn thành vụ án'
const REVIEW_PAGE = 'Xem lại tóm tắt'
const DAY_SHADE = '#d9d9d9'
const MAX_DOCUMENTS = 3
const MAX_PROGRESS_LENGTH = 8000
// Trang Tóm tắt: chỉ hiện % khi đã có ít nhất MIN_COMPARE lượt khác để so sánh.
// Lượt dưới MIN_RECORDED_SECONDS (nhanh bất thường) không được ghi, trừ mã Admin.
// Mỗi lượt được ghi một hàng riêng (mã được chuyển cho nhóm khác thì có thêm hàng mới, không ghi đè lượt cũ)
// và đều được tính vào thống kê, trừ lượt của mã Admin.
// Có thể tự thêm hàng vào tab của sản phẩm (vd. thời gian các buổi chơi thử): Thời gian chơi (giây) = số giây,
// Tính vào thống kê = "Có". Hàm themDuLieuMau thêm sẵn SAMPLE_COUNT lượt mẫu (mã "Mẫu"), xoaDuLieuMau xoá chúng đi.
const MIN_COMPARE = 20
const SAMPLE_CODE = 'Mẫu'
const SAMPLE_COUNT = 20
const MIN_RECORDED_SECONDS = 15 * 60
const MAX_RESULT_SECONDS = 7 * 24 * 60 * 60

// SHA-256 của "p1:<mã>" — giống codeHashes / adminCodeHash trong src/data/access.js (không để mã gốc trong mã nguồn)
const CODE_HASHES = [
  'cc6f3ababb8998e6efb480170407488ea260379dde5c649b80ef616e34db5ca6',
  'b5ee893b5970422f4fd8b246afd3ca0819ec26cab17fcae27b410d89997999be',
  'ceb68db10fd2f5d80746b7cf0dd06b002f39c8c3eae042bbf5d77792e3185db7',
  '37d598c677309e68c7639b00c557e16a2ed1da03cb510fb7b18043628d6eb363',
  'fe7e6055b71a751dff944730d83f04a9887a76e2f777dec94d6aa6ee83e88a7e',
  '4ff10289e247e6d512f7ee12c7972c70cbbca1a4ca1117253f8ef5f3afea96a0',
  '77085d6475198acc3177b85ed1196e677d17c4178f1c76c0d56daa9de6596f97',
  'aead45491353e6a32666cc55fa6c4e16d6c5fdaded52b66ab9a9023a9747296f',
  '9a70edbe2cd7933cd732a6b7862debe212ce5c13795dd9f246c10f3d75353a7e',
  '0342b770ffe90442458961f5b0e18214347dbc07f2036841cd0409f4b787ca9c',
  '423b44d09d2b0a6e5aa6c26832d0fad101f6d32f61ff60bb67d24c7f66f540b8',
  '320f2096b6de2aa412160b4782f040b5b47d8da3f5618338b1c3974d9d2fad76',
  '8db968a6515466a5bde80560eb8508f80d959443df187302e270aab889e7064b',
  '04733c73d1539c12ad70ef02b7a32a111a07a6b715a365f7f99d754c1513e403',
  '565f7804b56d1ba745d665019d74c9197211c6d5ab47649cf158ac34b27e5cc8',
  'f0265f7b6eef2d07db746e5366ee41e1dc0dd9c5fe8be32b6c12aa3445410ea3',
  '909c95f320e4acf24726fb24a22cdea06054f8c549b72632bd2159aee62d11aa',
  '78c4db85aa76d02b1e0a8ffa6defbd709b7dedb0eedfd1ac0b19e524891788ec',
  'e87743374e2ed70c9854b040888a0fc38e20cf297bb54b2a66617237335f00a6',
  '46040f024bed8b9ba5cb69376cc2ac35f2150b6ec179611db3f970cf213c392c',
  '6fff6ebd5e91e8f227bdf7311c8a24272320840f6ad493921ac170d196dea53b',
  '539720d096facaed35eb62877e983f561d973d51cad3c19e85f748803e9b8580',
  '8f6209f860fdeb9ce6ddae4b1754e3dc02412bfd73e4f2dc2a14681c169add24',
  'd0d8c2d144c7967024c19d2bb0e9c874af9c275dcabcee487a957449805cb8a1',
  '04591b6ae276d7541d322ca61a3e2d13e6911010669f8d1ce862b5a768d49a0d',
  'c9dc5f2e2b83950c0a254b511dd74164143a72cee90a3ea88adf684621500475',
  '38e24341a20ce3102b9ff2b7dac0c235d479639067f10c8a220dcf100e63e9db',
  '4e73c432aba1604506adada84c7ee914b7d2c145bedff5481de95540d5a967f4',
  '66364c58f9dddc8fed90b66b818ae81a8d0fa7c2d7abc43974b52a18f6e7a544',
  'cc66999b7398e181a51e9ae360c3727c52062b7140f965e55d4b63cd73b5417c',
  'd3128b43255c73ce491ffdf6fbbebf6cd72e85fef23a3568da0b26e8a4a4f5bd',
  'dd17230316bcb9a5a6cea50368ef0a32cf4ecd74859a250e346187613d0dc6bb',
  'f71a8054645efe3a80d31bdc9a971a1c72a765daed023a671591554c617575d8',
  '224e3cdd37aec8d52f1df2676518fd2d1a31e41d6956d60c34aacd999e3b5657',
  'd20a95ed1403a77e4ee7e5c4e8422b47fc4c50b957a26f9400b56acedf3a9138',
  'fdbdae1396113f396ab95470d0119cdff655851cd60936a9776e20eb386131e2',
  '6c2db5fcc9d0b462e6f481b0819786716f8f804182f29265b0fed57dfaa0ff5b',
  '0ffa87fcb727c32499882173a370f565579dd2acd2665e0b7f2b23dc3a5fe420',
  'eb3e1499a2796b9ec85e4f8085fbd026ca0685983d0366c8097a331647bf1d49',
  '109d7cd25acf871a89f9dc480ebf6450e176b1777b606a2f91b0aa3a98b1500c',
  '05995eabd7fab6a36ee4dc830125442b0b25ad9aa3a4bb2afdd0c8eba71cd064',
  'e0a039b62382effb3186a68d4563b4020a8da549fa6a1d4932e4023111d6a7bd',
  '40bb77047ed4fac3aec9086c5f920b8551106cf489e9705a1d49fc95f601149b',
  '55ce3c94cebcee5c341af325ca7659e1e48e25da763ed6759e74eb9b64ed9263',
  '6e6e19f697b8f61ae82056e4ee46bc85d3f14e50e70b9d9f6b8b68a6e1097115',
  '52bcc8fccf81b900c66e31c206255ce60cfa03a1b50b35289caf963113634dce',
  '55825c9a457876c729788f77d033492d9253f1026e58954f738ffab504987b90',
  'fc5b0137230346a602fa2716cda121889521b5f72c2b9c2583b5c26bb7f85941',
  '4778d0a3171c4d66e596233983b7d56af7f1cf14aed2e0a70b731a285ae4b8e8',
  '5b5a7a1587b79cf223944af741e389d8ec00b7a643fa6cf36931d8c0ca58cb14',
  'ff23079c16cb673284614383d5ba1a0fa805ccee14fe6df6a9dc6c70d5a8c2da',
  '206c991e6029ce8daaa176c4019b7c410d6fd49b12bac2c868d590c138d932f4',
  '2e438681a5ce918378df99fd2fb7ddc5fde38d5256ef1766a4903aa48019dbf1',
  '2391ef7ec2109751b11b4e328536d7019406fcf208245a91e234a1ae28c878b0',
  '161d9f851addc4be6369722aa4ffc6da0fb54a22de97fece80f94624a7063f61',
  '3b502ab746818ef692283b1f9bd66dd49cda86e0659831bd511203394fd89c37',
  '544dc3e9d62dcb280ba608497af082b64bf98d34e3fdfa9d762ae1622a1d6b43',
  '0347f722fb771aca3e7398c997d3d42014b5f583ba477fe0ff24803402bcdd9d',
  '326d1e0cba619f5c634151c7be1c64958df6699d070d6f18472e4e3ed6737999',
  '4f69dd3246d1364fd3fc6c5754a0327db37079728bd451e0f3a21ffe4fe3ff50',
  '03011538773d03f9eae1a3be43be113eb6969a438cc7211b04373ff767821a35',
  '24ab868c133c50881f607d50fbd0c030101052e2ee0abea47d8c380cb3a6eba9',
  '3817f46c4995052f70f8c30a4837c3a27b8b2cc677065c5a3c907c713796e995',
  'c70403244e9e9812bc494c4eccc5c581069010a78491db16c62e88fabeced2bf',
  '4b540623b214751ff00af26a97d50ab89e04947413417f6798a48f3778229742',
  '630dc739dce3ecc9dabb0a223a6075dc0b45bf745605042bdf8a5a4d2a4d52e2',
  '394c5cf8c1f749f570f7baa9bd706b3706fd4e3c2300bd092c66657d658576cd',
  'aeea8bb84f8f8b734cdc523e1f5722ce099e803adc06c56c77a4e2ff453721e4',
  '385213790267ca9d70e54622dd81c03851f64483256a47178c6fbdf45fba0ac2',
  '62068411b56c28853597970d900a33fcfb7496b2de05bec22e3e29cf24f68060',
  '25c17be223abaa8bef8d6b171165eb359cd6ef57eac5d9e914a269c414e63983',
  'b3b3f1e2c73ae510cdcb11786f2191a8b980f01ebc46af5929d424188d9f7d67',
  'f14917e60af190a088bd3255b8e494286ba77ee4848b8932e75e4873dc3f1863',
  '305afd83b1f00e3bd3800aff3f3f4c5141201da8785e759262b9d41f0b0e2170',
  '696f9a1aeb3623f3e18e972944abf720e11996b7f8c031caaa78646e79928232',
  'fd0bed65ff67e3d4468be094ecb2f2ad1c0f997ef816a37c3100240b8526c3a4',
  '12e95dafce3f9afcbd815875c2246e0258ee1141efb2cb6fd93e3fafa42f5f64',
  'ae66edc387d9706cd783fd2f4e3843763d25b3ea10bc977199f4b3ee50eb4187',
  '64d929e28d955b8fa9e7180d6a231ac8f6263f2d72f02944d68cd64bc1a1605d',
  'f0838ee3a5148a04901abe84a87cc97e0ce644b6329f2f772e496ecf97c4ecdd',
  'be5c892d10be59be7487250ad8bbe2654c32e7d7f73a517eec3f8c5e00753d90',
  '4f3d00439c11542b0ed4503b9b34c9b60bffa2eafe17560bcda244fb5611d13a',
  '63aac61b44c983d0a252f3fa7dddd082c9997386e77d8329c4fc3099be75f2be',
  '8c7efdfb57231bbaa459be69dc7d1bfd3583237b976226cd7402de58ccbca00f',
  'e17456c9a25d5c7378f498645455f19f5474c5f557bbfa0cd7c6dc77b0ecba8a',
  '6064a7a3e4d3d7486ae69e060d227a92ef7687ebcebd6583aefbb8d81633777a',
  '70f1715fdf5773d4f990f502ca52915490d2c3a922d5ef26212d166dfd055f87',
  'e1b31a2f1d231f2359cbfab624f05e0b65622f5a13b9a2a91eab302169f30d4d',
  '0dfd8363c19e3b6d234fb8784dcaea79efc8d614dd0570e28d664179207d7b21',
  'a3b52b3f0562f0c81216c9769d39fb9d868f7e50f35ca2b5b27fc8789a6d96bb',
  'c0bad2a97dd74dbc7928344f1c7045c3637230ccfa5d2344fe7498df9cddf7ce',
  '7856907543e71730615dce6586a53b0e252604df5a0b9406d91448ee77c6cac2',
  '24a21b422fb103495ae46a19ccaeaca3a12295d463db0848bbb7f327ebe25126',
  'a084b8a859c7194eae70a867eebf055caa2b1269118347ac52d4c295335a3af0',
  '7798ace78bcf077c4793d9559ce365574e843af947e217378e75aee596de7985',
  'e4816e0a370759f6b47408d044171845373f43385bec67a547c2dcd21f5b085d',
  '7ff23644ed197eca7a422af902b7a0b536699921ca47b23223d87c1f48247c6a',
  'e17bd9c7c83691ef4880468c4b8f4acfc5f66aee0249a5116204650797713666',
  '2467c814c0de5e0d40e83f04a456d3a58ae3c1fe0fa2b20454aa3bc7623f6bcf',
  'e7edddd8c17f051daddf7fdd5a6ad176ac5445e69909cc1296c24e8af379ba77',
  '1a1f50afde49e1231205ce46a652d77b331084e95d0d7a44a3f4397707054d40',
  '5aca992407ef58d98ca63969eab5be7a22a3515335d3dad825c679310d32947b',
  'f013b02e7cba1b7a2d404f2dba2275492175c4727ae621e2e2fa1d431c009bbe',
  '1b5a1fb287cacef8dea8bbb4ce1e8d6ebb3bb43944603f49ea7ca842adee944e',
  '094d46c3eec2755eac541f74223ebf8b384bc5773ef659572b284eccea8074f8',
  'c7fcdce6d49a7a5c6ba9c29a953e859bd74933d4a80b4d629f8bbfc54d229fd3',
  'b08cf3943389d68bd31675884b38ddfe856774fdbe1195a21beca6f7a7f9c796',
  '2f1cc09e49130f99e147552f33150dc37510fbebbb22047427bfaf6351c109ef',
  '7c03a27005ab113de4195dc534104227dedfdac5bf4913b5d261707e032bc9a5',
  'ef253e23fde8160027d60c357261491940dd18d0012d1a9420c73f3a2ee7568c',
  '87caf85c1562dd398116e6938da282f1f19d95220452e73def5439c728856a18',
  'd5314569bd10cf7a27c7cba3af91464415e737813052e4cb0e6a2575e414b246',
  '6038e1ed0cfd08df910ccd21dfb76ca8e0807b6a42949d5613b3b55671501c38',
  '7e6152fa510b988e38faeb517f545a02cfe81f782f96500b68c86ab08130d709',
  '097caed65db7217b11ce05050137e2ef3c2feb71d2c4cccb85342a0a837d03d1',
  '19f43c23d3a2f7a8b7698e7ed5441184a01e37ac511b928abbc5999031f02d61',
  '9acad431d1b28e3f7cc814aef075e368f79e13c1d1152ee9063b57902d9c4d1e',
  'ddc1e103fdd74facacd75256ca757bac71e586ea27c04451e4017c161de5e7fa',
  '95fbe3f859826767226ff5e689934f5f7b4178f12e948e83ba0c35aba7f2f4a4',
  '2b25e27415eb80b1ce80998707f1fafe57f42641de697f8cd924e25b87604257',
  '2bf6c8738168116c69d5fd36a231c85e477aef8dd3e43f1e08172c276259883e',
  '437dbc69606a176d7975b6411b930f0cdd0db0ef78e63e9ff367cd81b63f0e1e',
  '5069c9954b1b3528ca8870dca8daf6f1551312d7c7f7a2800e741c5cfa9ef0c5',
  'eeff8bee87be6ff9b3cce79cc9e685bad6b4165db07166eccc4b7867d4af3bf2',
  '8af2a8a020266c7e9f98375b3dfb42c8991981290b4f287ec73507d4f67160ca',
  '1d6b1f0165d0aa73a4ff4dd6d465609bfdf273ee3f74c8c23a930316e05830aa',
  'd711ca293e9465029bd978023e6f33288d3d17765c4d0e62d829b3426e62f0b6',
  '3a75b49c43f20b2f4dd03a58a0b327f1dce8bb094b241d3543c7d819c86cf08d',
  'd24c8a4ffed6cfa4b751fa7aab6e07242162416470fb5eb2dd0919210ed58ef1',
  '0afa6343f3efb9af4731e571484369a8efb66cc4d8f97ebab90c4502287e7c54',
  'c33d7b6a0df898313a5c935caffafb48779ff7c2c35e5a5708195f2ee22147a6',
  '4f33b72bd1781fb1d630a6cd1df034dd7e8be4ac929187b0727ffcd48128271c',
  '85f4d5107c6ab9080e9c9991ceaca76e4628e1e049c9ba3e1de2b71d045b04b4',
  'bfdd368be0606dc5be3a9b21e9f9703c45742ae76f94bf997c6a1bf7cbdbb80e',
  '723b6855c1fc732bc17cbe9623372b9aac1de3f06c2ed571a55cba2de0c9ee93',
  'ba1e960ab1fb46463dff899bcb5a23ddda0c2e58bc492de7bc6ff7b8efc8c8ee',
  '1c3efb40007c5032c5da874ebef1305681ccbc7786bd1bbb736ff49befb64a02',
  '8e4ce92302f3a3c6eee1a22a52dfb4ce0a7031394cab20f3fe1f1ebd685f7843',
  '6fa16ad6606857e2b378850f101668b55547e5852b833eb464c94cc3b739c76f',
  'cd2e0caa4281221031e25006c54c201473de04fba5facfebf6c61368b56cabc8',
  'dd4da2df6b2d98a33e855d2a85efd270e0f2ef4ee0b418f67f6c80345136ac25',
  'e39d4103686f4133d89a269b84be6c193042dae552237bc7111fc91f7a7e4b55',
  '4ab2cfa41c7fbc8fc907c8120d16d796aacc11af49412b7b75e9467f16f671bb',
  '10ab0a17b71f169ccb1dfc4f62fbfb050142d2372891f9666fe58d11608adfa2',
  '8731ed517e7976d0df9f46c5eb93bc264089afe3f4240af532f956ad84e262a0',
  '03e7927cdb34804620e41aa40bfe97bdeebffde002e58bece9f7de878c1affe7',
  'd174aca1055453b27e5ffff6b9b0e24379e1e77f68dd7f8a3629b1da45c88d72',
  '0c0244ba4267715c0586631a4ccd712fe76db49fd6f0ff1c2b1cc1718e494099',
  '6dc1ab79d2070fd2e40e9eb3132d47746dc7a428aed8926132dd8e346136fd9a',
  '18a4a6085f2d3276744e7a552097ff9a277575ed74c47e6e94eee17cd677f3bc',
  'ab2190bcc5dfd75fc91141659653a8763365ac9aa7b909b5b3018e6ac15aa988',
  '7168de398a7a71c01e9cc8adac64b6d94153c6696368dbf44f118a0e62f1ae9e',
  '75e8f60b3333113f3970de2b3f1447039a7cfeae58e1e9a2158f9b2af8386c44',
]
const ADMIN_CODE_HASH = 'd8d29ce91917f861eeb68a86562bb2c152bb0b713a86586d33ece39ef219bf8a'

function doPost(e) {
  try {
    const request = JSON.parse(e.postData.contents)
    if (request.action === 'doc-request') return reply(handleDocRequest(request))
    if (request.action === 'access') return reply(handleAccess(request))
    if (request.action === 'progress') return reply(handleProgress(request))
    if (request.action === 'result') return reply(handleResult(request))
    return reply({ ok: false })
  } catch (error) {
    console.error(error)
    return reply({ ok: false })
  }
}

function handleDocRequest(request) {
  const email = String(request.email || '').trim()
  const documents = (Array.isArray(request.documents) ? request.documents : [])
    .map((doc) => String((doc && doc.label) || '').trim())
    .filter(Boolean)
    .slice(0, MAX_DOCUMENTS)
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(email) || documents.length === 0) return { ok: false }

  // "P1 - Phạm Thùy Chi", "P2 - <tên vụ án>"… theo productId và tên vụ án web gửi lên
  const product = [text(request.productId, 20).toUpperCase(), text(request.caseTitle, 120)].filter(Boolean).join(' - ')
  MailApp.sendEmail({
    to: NOTIFY_EMAIL,
    replyTo: email,
    subject: `Yêu cầu hỗ trợ hồ sơ – ${product}`,
    body:
      'Dear team Kính Lúp,\n' +
      `${email} đã gửi yêu cầu hỗ trợ về sản phẩm ${product}. ` +
      `Các hồ sơ cần hỗ trợ bao gồm ${joinVietnamese(documents)}. ` +
      'Vui lòng team liên hệ với khách hàng để biết thêm chi tiết và hỗ trợ.',
  })
  return { ok: true }
}

// Ghi lượt truy cập; trang đang chơi = trang đã lưu của mã (chưa chơi hoặc bấm Chơi mới thì là trang bắt đầu,
// đã phá xong mà bấm Tiếp tục thì là "Xem lại tóm tắt")
function handleAccess(request) {
  const player = checkCode(request)
  if (!player) return { ok: false }
  const progress = readProgress(player)
  let page = text(request.startLabel, 80)
  if (!request.restart && progress && progress.finished) page = REVIEW_PAGE
  else if (!request.restart && progress && progress.pageLabel) page = progress.pageLabel
  const sheet = productSheet(player.productId)
  sheet.appendRow([new Date(), player.label, text(request.location, 120) || 'Không xác định', page])
  shadeDays(sheet)
  return { ok: true, progress }
}

function handleProgress(request) {
  const player = checkCode(request)
  const json = JSON.stringify(request.progress || null)
  if (!player || !request.progress || json.length > MAX_PROGRESS_LENGTH) return { ok: false }
  PropertiesService.getScriptProperties().setProperty(progressKey(player), json)
  return { ok: true }
}

// Ghi thời gian chơi của lượt (gửi lại cùng lượt thì không ghi thêm) và so sánh với các lượt được tính vào thống kê
function handleResult(request) {
  const player = checkCode(request)
  const seconds = Math.round(Number(request.seconds))
  const runId = text(request.runId, 20)
  if (!player || !runId || !(seconds > 0 && seconds <= MAX_RESULT_SECONDS)) return { ok: false }

  // Khoá: trang cuối và trang Tóm tắt có thể gửi cùng lúc, tránh ghi trùng một lượt
  const lock = LockService.getScriptLock()
  lock.waitLock(10000)
  try {
    const sheet = productSheet(player.productId)
    const rows = sheet.getDataRange().getValues().slice(1)
    let own = rows.find((row) => String(row[1]) === player.label && String(row[4]) === runId)
    if (!own) {
      const location = text(request.location, 120) || 'Không xác định'
      const minutes = Math.round(seconds / 6) / 10
      own = [new Date(), player.label, location, FINISHED_PAGE, runId, minutes, seconds, player.admin ? 'Không' : 'Có']
      // Lượt quá nhanh: vẫn so sánh để hiện trên trang Tóm tắt nhưng không ghi vào Sheet
      if (player.admin || seconds >= MIN_RECORDED_SECONDS) {
        sheet.appendRow(own)
        shadeDays(sheet)
        rows.push(own)
      }
    }

    const ownSeconds = Number(own[6])
    const others = rows
      .filter((row) => row !== own && row[7] === 'Có' && Number(row[6]) > 0)
      .map((row) => Number(row[6]))
    const slower = others.filter((value) => value > ownSeconds).length
    // Thời gian nhanh nhất / chậm nhất trong các lượt được so sánh, tính cả lượt này (hiện ở hai đầu thanh vị trí)
    const all = others.concat(ownSeconds)
    return {
      ok: true,
      seconds: ownSeconds,
      compared: others.length,
      fasterThan: others.length >= MIN_COMPARE ? Math.round((slower / others.length) * 100) : null,
      fastest: Math.min.apply(null, all),
      slowest: Math.max.apply(null, all),
    }
  } finally {
    lock.releaseLock()
  }
}

function checkCode(request) {
  const productId = text(request.productId, 20)
  const code = text(request.code, 20).toUpperCase()
  const hash = sha256(`${productId}:${code}`)
  if (hash === ADMIN_CODE_HASH) return { productId, code, label: `${code} (Admin)`, admin: true }
  return CODE_HASHES.indexOf(hash) >= 0 ? { productId, code, label: code } : null
}

function progressKey(player) {
  return `${PROGRESS_PREFIX}${player.productId}:${player.code}`
}

function readProgress(player) {
  const json = PropertiesService.getScriptProperties().getProperty(progressKey(player))
  return json ? JSON.parse(json) : null
}

// Chạy theo trigger mỗi ngày: thống kê 24 giờ qua của tất cả sản phẩm (mọi tab "Thời gian chơi - P1", "- P2"…),
// mỗi sản phẩm một phần riêng gồm câu tóm tắt và bảng Mã truy cập · Giờ truy cập · Vị trí truy cập · Trang đang chơi
function guiThongKe() {
  const since = Date.now() - 24 * 60 * 60 * 1000
  const today = Utilities.formatDate(new Date(), TIME_ZONE, 'dd/MM/yyyy')
  const cell = 'border:1px solid #c9b8ad;padding:6px 10px;text-align:left'
  const head = ['Mã truy cập', 'Giờ truy cập', 'Vị trí truy cập', 'Trang đang chơi']
    .map((title) => `<th style="${cell};background:#5b1a1a;color:#fff">${title}</th>`)
    .join('')

  const sections = productSheets().map((sheet) => {
    const product = sheet.getName().slice(SHEET_PREFIX.length)
    const rows = sheet
      .getDataRange()
      .getValues()
      .slice(1)
      .filter((row) => row[0] instanceof Date && row[0].getTime() >= since)
      .sort((a, b) => String(a[1]).localeCompare(String(b[1])) || a[0] - b[0])
    const visits = rows.filter((row) => row[3] !== FINISHED_PAGE)
    const finished = rows.length - visits.length
    const codes = new Set(visits.map((row) => row[1]))
    const summary = rows.length
      ? `Sản phẩm ${product}: trong 24 giờ qua có ${visits.length} lượt truy cập từ ${codes.size} mã truy cập` +
        (finished ? `, ${finished} lượt phá xong vụ án.` : '.')
      : `Sản phẩm ${product}: trong 24 giờ qua chưa có lượt truy cập nào.`
    const body = rows
      .map((row) => {
        // Hàng hoàn thành: ghi kèm thời gian chơi, vd. "Hoàn thành vụ án (82 phút)"
        const page = row[3] === FINISHED_PAGE ? `${FINISHED_PAGE} (${Math.round(Number(row[6]) / 60)} phút)` : row[3]
        const values = [row[1], Utilities.formatDate(row[0], TIME_ZONE, 'HH:mm dd/MM/yyyy'), row[2], page]
        return `<tr>${values.map((value) => `<td style="${cell}">${escapeHtml(value)}</td>`).join('')}</tr>`
      })
      .join('')
    const html =
      `<h3 style="font-family:Arial,sans-serif;margin:22px 0 6px">Sản phẩm ${escapeHtml(product)}</h3>` +
      `<p style="margin:0 0 8px">${escapeHtml(summary)}</p>` +
      (rows.length ? `<table style="border-collapse:collapse;font-family:Arial,sans-serif;font-size:14px"><tr>${head}</tr>${body}</table>` : '')
    return { summary, html }
  })

  MailApp.sendEmail({
    to: NOTIFY_EMAIL,
    subject: `Thống kê truy cập 24 giờ qua – ${today}`,
    body: sections.map((section) => section.summary).join('\n'),
    htmlBody: `<p>Dear team Kính Lúp,</p>${sections.map((section) => section.html).join('')}`,
  })
}

// Chạy tay một lần: thêm SAMPLE_COUNT lượt mẫu vào tab "Thời gian chơi - P1", thời gian ngẫu nhiên 50 phút – 2 giờ,
// để trang Tóm tắt có dữ liệu so sánh ngay. Cột Thời gian để trống nên email thống kê hằng ngày không đếm các hàng này.
// Đã có lượt mẫu thì không thêm nữa (chạy lại không bị nhân đôi).
function themDuLieuMau() {
  const sheet = productSheet('p1')
  const hasSamples = sheet
    .getDataRange()
    .getValues()
    .some((row) => row[1] === SAMPLE_CODE)
  if (hasSamples) {
    console.log('Tab đã có lượt mẫu, không thêm nữa.')
    return
  }
  for (let index = 1; index <= SAMPLE_COUNT; index++) {
    const seconds = Math.round((50 + Math.random() * 70) * 60)
    sheet.appendRow(['', SAMPLE_CODE, '', 'Dữ liệu mẫu', `mau-${index}`, Math.round(seconds / 6) / 10, seconds, 'Có'])
  }
  console.log(`Đã thêm ${SAMPLE_COUNT} lượt mẫu.`)
}

// Chạy tay một lần: thêm SAMPLE_COUNT lượt mẫu chơi lâu (ngẫu nhiên 2 – 4 giờ) vào tab "Thời gian chơi - P1",
// Lượt chơi "mau-dai-1"… Đã có các lượt này thì không thêm nữa. xoaDuLieuMau xoá cả các lượt này (cùng mã "Mẫu").
function themDuLieuMauDai() {
  const sheet = productSheet('p1')
  const hasSamples = sheet
    .getDataRange()
    .getValues()
    .some((row) => row[1] === SAMPLE_CODE && String(row[4]).indexOf('mau-dai-') === 0)
  if (hasSamples) {
    console.log('Tab đã có lượt mẫu 2 – 4 giờ, không thêm nữa.')
    return
  }
  for (let index = 1; index <= SAMPLE_COUNT; index++) {
    const seconds = Math.round((120 + Math.random() * 120) * 60)
    sheet.appendRow(['', SAMPLE_CODE, '', 'Dữ liệu mẫu', `mau-dai-${index}`, Math.round(seconds / 6) / 10, seconds, 'Có'])
  }
  console.log(`Đã thêm ${SAMPLE_COUNT} lượt mẫu 2 – 4 giờ.`)
}

// Chạy tay một lần: thêm SAMPLE_COUNT lượt mẫu chơi rất lâu (ngẫu nhiên 7 – 8 giờ) vào tab "Thời gian chơi - P1",
// Lượt chơi "mau-7-8h-1"… Đã có các lượt này thì không thêm nữa. xoaDuLieuMau xoá cả các lượt này (cùng mã "Mẫu").
function themDuLieuMau78() {
  const sheet = productSheet('p1')
  const hasSamples = sheet
    .getDataRange()
    .getValues()
    .some((row) => row[1] === SAMPLE_CODE && String(row[4]).indexOf('mau-7-8h-') === 0)
  if (hasSamples) {
    console.log('Tab đã có lượt mẫu 7 – 8 giờ, không thêm nữa.')
    return
  }
  for (let index = 1; index <= SAMPLE_COUNT; index++) {
    const seconds = Math.round((420 + Math.random() * 60) * 60)
    sheet.appendRow(['', SAMPLE_CODE, '', 'Dữ liệu mẫu', `mau-7-8h-${index}`, Math.round(seconds / 6) / 10, seconds, 'Có'])
  }
  console.log(`Đã thêm ${SAMPLE_COUNT} lượt mẫu 7 – 8 giờ.`)
}

// Chạy tay khi đã có đủ lượt chơi thật: xoá mọi hàng mã "Mẫu" trong tab "Thời gian chơi - P1"
function xoaDuLieuMau() {
  const sheet = productSheet('p1')
  const values = sheet.getDataRange().getValues()
  let removed = 0
  // Xoá từ dưới lên để số thứ tự các hàng phía trên không bị dịch
  for (let index = values.length - 1; index >= 1; index--) {
    if (values[index][1] === SAMPLE_CODE) {
      sheet.deleteRow(index + 1)
      removed++
    }
  }
  console.log(`Đã xoá ${removed} lượt mẫu.`)
}

// Chạy ở Sheet CŨ khi chuyển tài khoản: chép tiến trình chơi của mọi mã ra tab "Sao lưu tiến trình" (ghi đè bản sao lưu trước)
function xuatTienTrinh() {
  const properties = PropertiesService.getScriptProperties().getProperties()
  const rows = Object.keys(properties)
    .filter((key) => key.indexOf(PROGRESS_PREFIX) === 0)
    .sort()
    .map((key) => [key, properties[key]])
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet()
  const sheet = spreadsheet.getSheetByName(PROGRESS_BACKUP_SHEET) || spreadsheet.insertSheet(PROGRESS_BACKUP_SHEET)
  sheet.clear()
  sheet.getRange('A:B').setNumberFormat('@')
  sheet.getRange(1, 1, 1, 2).setValues([['Khoá', 'Tiến trình (JSON)']])
  if (rows.length > 0) sheet.getRange(2, 1, rows.length, 2).setValues(rows)
  console.log(`Đã sao lưu tiến trình của ${rows.length} mã vào tab "${PROGRESS_BACKUP_SHEET}".`)
}

// Chạy ở Sheet MỚI khi chuyển tài khoản: chép lượt truy cập/kết quả và tiến trình từ Sheet cũ (OLD_SPREADSHEET_ID).
// Chỉ đọc Sheet cũ. Hàng cũ và hàng mới được gộp, bỏ hàng trùng, xếp theo Thời gian; chạy lại không bị nhân đôi.
function chuyenDuLieuCu() {
  if (!OLD_SPREADSHEET_ID) throw new Error('Hãy điền ID Sheet cũ vào OLD_SPREADSHEET_ID rồi chạy lại.')
  const old = SpreadsheetApp.openById(OLD_SPREADSHEET_ID)
  const width = LOG_HEADER.length
  const report = []

  old.getSheets().forEach((oldSheet) => {
    const name = oldSheet.getName()
    const match = SHEET_NAME.exec(name) || /^P(\d+)$/.exec(name)
    if (!match || oldSheet.getLastRow() < 2) return
    const sheet = productSheet(`p${match[1]}`)
    const oldRows = oldSheet.getRange(2, 1, oldSheet.getLastRow() - 1, width).getValues()
    const newRows = sheet.getLastRow() > 1 ? sheet.getRange(2, 1, sheet.getLastRow() - 1, width).getValues() : []
    const seen = {}
    const merged = oldRows.concat(newRows).filter((row) => {
      if (row.every((cell) => cell === '')) return false
      const key = JSON.stringify(row.map((cell) => (cell instanceof Date ? cell.getTime() : cell)))
      if (seen[key]) return false
      seen[key] = true
      return true
    })
    const time = (row) => (row[0] instanceof Date ? row[0].getTime() : 0)
    merged.sort((a, b) => time(a) - time(b))
    if (merged.length > 0) sheet.getRange(2, 1, merged.length, width).setValues(merged)
    shadeDays(sheet)
    report.push(`${sheet.getName()}: ${merged.length - newRows.length} hàng từ Sheet cũ`)
  })

  const backup = old.getSheetByName(PROGRESS_BACKUP_SHEET)
  let imported = 0
  if (backup && backup.getLastRow() > 1) {
    const properties = PropertiesService.getScriptProperties()
    backup
      .getRange(2, 1, backup.getLastRow() - 1, 2)
      .getValues()
      .forEach(([key, json]) => {
        if (String(key).indexOf(PROGRESS_PREFIX) !== 0 || !json || properties.getProperty(key)) return
        properties.setProperty(String(key), String(json))
        imported++
      })
  } else {
    report.push(`Chưa có tab "${PROGRESS_BACKUP_SHEET}" ở Sheet cũ: chạy xuatTienTrinh ở Sheet cũ trước để chép tiến trình.`)
  }
  report.push(`Tiến trình: ${imported} mã`)
  console.log(report.join('\n'))
}

// Chạy một lần sau khi dán script: tạo lịch gửi thống kê mỗi ngày lúc 8 giờ sáng và lịch tự đặt tên tab mới.
// Trang tính "Truy cập" cũ (chỉ có P1) được đổi thành tab "Thời gian chơi - P1", bỏ cột "Vụ án" và tô xám cách ngày.
function caiDat() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet()
  const legacy = spreadsheet.getSheetByName(LEGACY_LOG_SHEET)
  if (legacy && productSheets().length === 0) {
    if (legacy.getRange(1, 3).getValue() === 'Vụ án') legacy.deleteColumn(3)
    legacy.setName(`${SHEET_PREFIX}P1`)
    prepareLogSheet(legacy)
    shadeDays(legacy)
  }
  ScriptApp.getProjectTriggers()
    .filter((trigger) => ['guiThongKe', 'khiThemTab'].indexOf(trigger.getHandlerFunction()) >= 0)
    .forEach((trigger) => ScriptApp.deleteTrigger(trigger))
  ScriptApp.newTrigger('guiThongKe').timeBased().everyDays(1).atHour(8).inTimezone(TIME_ZONE).create()
  ScriptApp.newTrigger('khiThemTab').forSpreadsheet(spreadsheet).onChange().create()
}

// Chạy theo trigger khi bấm "+" thêm tab: tab trống mới được đặt tên "Thời gian chơi - P(n+1)" (đang có đến P1 thì
// thành P2) và dựng sẵn hàng tiêu đề như tab của P1, để lượt truy cập và thời gian chơi của sản phẩm đó ghi vào đây.
function khiThemTab(e) {
  if (e && e.changeType !== 'INSERT_GRID') return
  SpreadsheetApp.getActiveSpreadsheet()
    .getSheets()
    .filter((sheet) => !SHEET_NAME.test(sheet.getName()) && !/^P\d+$/.test(sheet.getName()))
    .filter((sheet) => sheet.getName() !== LEGACY_LOG_SHEET && sheet.getLastRow() === 0)
    .forEach((sheet) => {
      sheet.setName(`${SHEET_PREFIX}P${nextProductNumber()}`)
      prepareLogSheet(sheet)
    })
}

// Tab của sản phẩm: "Thời gian chơi - P1"… Tab cũ tên "P1" (bản trước) được đổi tên, giữ dữ liệu truy cập.
function productSheet(productId) {
  const product = productId.toUpperCase()
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet()
  let sheet = spreadsheet.getSheetByName(SHEET_PREFIX + product)
  if (sheet) return sheet
  sheet = spreadsheet.getSheetByName(product)
  if (sheet) sheet.setName(SHEET_PREFIX + product)
  else sheet = spreadsheet.insertSheet(SHEET_PREFIX + product)
  prepareLogSheet(sheet)
  return sheet
}

// Ghi hàng tiêu đề (tab cũ chỉ có 4 cột thì bổ sung tiêu đề các cột thời gian chơi)
function prepareLogSheet(sheet) {
  sheet.getRange(1, 1, 1, LOG_HEADER.length).setValues([LOG_HEADER])
  sheet.setFrozenRows(1)
  // Mã truy cập + Lượt chơi để dạng chữ: Sheets không bỏ số 0 đầu mã (vd. "0123")
  sheet.getRange('B:B').setNumberFormat('@')
  sheet.getRange('E:E').setNumberFormat('@')
}

function nextProductNumber() {
  return productSheets().reduce((max, sheet) => Math.max(max, productNumber(sheet)), 0) + 1
}

function productNumber(sheet) {
  return Number(SHEET_NAME.exec(sheet.getName())[1])
}

// Các tab sản phẩm theo thứ tự P1, P2…; tab cũ tên "P1", "P2"… được đổi tên trước
function productSheets() {
  const spreadsheet = SpreadsheetApp.getActiveSpreadsheet()
  spreadsheet
    .getSheets()
    .filter((sheet) => /^P\d+$/.test(sheet.getName()))
    .forEach((sheet) => productSheet(sheet.getName()))
  return spreadsheet
    .getSheets()
    .filter((sheet) => SHEET_NAME.test(sheet.getName()))
    .sort((a, b) => productNumber(a) - productNumber(b))
}

// Tô xám cột Thời gian cách ngày (ngày thứ 1, 3, 5… có lượt truy cập) để dễ phân biệt các ngày
function shadeDays(sheet) {
  const count = sheet.getLastRow() - 1
  if (count < 1) return
  const range = sheet.getRange(2, 1, count, 1)
  let previousDay = null
  let shaded = false
  const colors = range.getValues().map(([time]) => {
    const day = time instanceof Date ? Utilities.formatDate(time, TIME_ZONE, 'yyyy-MM-dd') : String(time)
    if (day !== previousDay) {
      shaded = previousDay === null ? true : !shaded
      previousDay = day
    }
    return [shaded ? DAY_SHADE : null]
  })
  range.setBackgrounds(colors)
}

// "A" · "A và B" · "A, B và C"
function joinVietnamese(items) {
  if (items.length <= 1) return items.join('')
  return `${items.slice(0, -1).join(', ')} và ${items[items.length - 1]}`
}

function text(value, maxLength) {
  return String(value || '').trim().slice(0, maxLength)
}

function sha256(value) {
  return Utilities.computeDigest(Utilities.DigestAlgorithm.SHA_256, value, Utilities.Charset.UTF_8)
    .map((byte) => ((byte + 256) % 256).toString(16).padStart(2, '0'))
    .join('')
}

function escapeHtml(value) {
  return String(value).replace(/[&<>"]/g, (char) => ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;' })[char])
}

function reply(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON)
}
