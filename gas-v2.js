const SPRING_SHEET_ID = '1f0Ah3DwmVb6I94rl0TjwE-etLBcO9LLZn2MkEJzeEuw';
const SPRING_SHEET_NAME = 'Form Responses 1';
const ATTENDANCE_DB_NAME = 'Attendance_DB';
const COURSE_INFO_SHEET = 'Course Info';

const TRIAL_SHEET_ID = '1WlvvIPpfW8qjPk7htwkDfwGIhRG4De4h_tuOA-mneOU';
const TRIAL_SHEET_NAME = 'Form Responses 1';

function doGet(e) {
  const action = e.parameter.action;
  const formType = e.parameter.formType || 'spring';
  if (action === 'search') return formType === 'trial' ? searchTrial(e.parameter.name) : searchSpring(e.parameter.name);
  if (action === 'getStudentCourses') return getStudentCourses(e.parameter.studentName);
  if (action === 'getCourseDates') return getCourseDates(e.parameter.courseId);
  if (action === 'getAllCourses') return getAllCourses();
  if (action === 'getTrialCourseOptions') return getTrialCourseOptions();
  if (action === 'ping') return jsonResponse({ ok: true, time: new Date().toISOString() });
  return jsonResponse({ error: 'Invalid action' });
}

function doPost(e) {
  const data = JSON.parse(e.postData.contents);
  if (data.action === 'update') return data.formType === 'trial' ? updateTrial(data) : updateSpring(data);
  if (data.action === 'updateAttendance') return updateAttendance(data);
  if (data.action === 'addMakeup') return addMakeup(data);
  return jsonResponse({ error: 'Invalid action' });
}

// ==========================================
// 搜尋
// ==========================================
function searchSpring(name) {
  const sheet = SpreadsheetApp.openById(SPRING_SHEET_ID).getSheetByName(SPRING_SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  const results = [];
  for (let i = 1; i < data.length; i++) {
    if (!isMatch(String(data[i][1]).trim(), name)) continue;
    results.push({
      row: i + 1,
      name: data[i][1],
      paid: data[i][55],
      last5: data[i][56],
      payDate: data[i][57],
      paymentSlip: data[i][50]
    });
  }
  return jsonResponse(results);
}

function searchTrial(name) {
  const sheet = SpreadsheetApp.openById(TRIAL_SHEET_ID).getSheetByName(TRIAL_SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  const results = [];
  for (let i = 1; i < data.length; i++) {
    if (!isMatch(String(data[i][2]).trim(), name)) continue;
    results.push({
      row: i + 1,
      name: data[i][2],
      paymentSlip: data[i][53],
      notified: data[i][54],
      paid: data[i][55],
      last5: data[i][56],
      payDate: data[i][57],
      trackStatus: data[i][59],
      feedbackMsg: data[i][61],
      trialDate1: data[i][28],
      trialDate2: data[i][31],
      courseLogicDebate: data[i][29],
      courseWriting: data[i][30],
      courseLogicDebate2: data[i][32],
      courseWriting2: data[i][33]
    });
  }
  return jsonResponse(results);
}

// ==========================================
// 學生報名課程（依序查 X Y AB AC 欄）
// ==========================================
function getStudentCourses(studentName) {
  const sheet = SpreadsheetApp.openById(SPRING_SHEET_ID).getSheetByName(SPRING_SHEET_NAME);
  const data = sheet.getDataRange().getValues();
  const courses = new Set();
  for (let i = 1; i < data.length; i++) {
    if (String(data[i][1]).trim() !== studentName.trim()) continue;
    [23, 24, 27, 28].forEach(col => {
      const val = String(data[i][col]).trim();
      if (val && val !== '' && val !== 'undefined') {
        val.split('\n').forEach(c => { const t = c.trim(); if (t) courses.add(t); });
      }
    });
  }
  return jsonResponse([...courses]);
}

// ==========================================
// 全部課程清單（Course Info C46:C71）
// ==========================================
function getAllCourses() {
  const sheet = SpreadsheetApp.openById(SPRING_SHEET_ID).getSheetByName(COURSE_INFO_SHEET);
  const data = sheet.getRange('C46:C71').getValues();
  return jsonResponse(data.map(r => String(r[0]).trim()).filter(v => v !== ''));
}

// ==========================================
// 課程日期（從 Course Info E欄解析）
// ==========================================
function getCourseDates(courseId) {
  const sheet = SpreadsheetApp.openById(SPRING_SHEET_ID).getSheetByName(COURSE_INFO_SHEET);
  const data = sheet.getRange('C46:E71').getValues();
  let dateString = '';
  for (let i = 0; i < data.length; i++) {
    if (String(data[i][0]).trim() === courseId.trim()) {
      dateString = String(data[i][2]).trim();
      break;
    }
  }
  if (!dateString) return jsonResponse([]);

  const result = [];
  dateString.split(',').map(d => d.trim()).filter(d => d !== '').forEach(d => {
    const parts = d.split('/');
    if (parts.length === 2) {
      const month = parts[0].trim().padStart(2, '0');
      const day = parts[1].trim().padStart(2, '0');
      result.push({ display: `2026/${month}/${day}`, raw: `2026/${month}/${day}` });
    }
  });
  return jsonResponse(result);
}

// ==========================================
// Trial 課程選項（Course Info C46:C71）
// ==========================================
function getTrialCourseOptions() {
  const sheet = SpreadsheetApp.openById(TRIAL_SHEET_ID).getSheetByName(COURSE_INFO_SHEET);
  const values = sheet.getRange('C46:C71').getValues();
  return jsonResponse(values.map(r => String(r[0]).trim()).filter(v => v !== ''));
}

// ==========================================
// 從課程名稱判斷日期列（row index，0-based）
// ==========================================
function getDateRowIndex(courseId) {
  const name = courseId.toLowerCase();
  if (name.includes('mon') || name.includes('星期一')) return 0;
  if (name.includes('wed') || name.includes('星期三')) return 1;
  if (name.includes('thu') || name.includes('星期四')) return 2;
  if (name.includes('fri') || name.includes('星期五')) return 3;
  if (name.includes('sat') || name.includes('星期六')) return 4;
  return 0;
}

// ==========================================
// 請假：找日期欄位 → 修改格子
// ==========================================
function updateAttendance(data) {
  const sheet = SpreadsheetApp.openById(SPRING_SHEET_ID).getSheetByName(ATTENDANCE_DB_NAME);
  const allData = sheet.getDataRange().getValues();

  const dateRowIndex = getDateRowIndex(data.courseId);
  const headerRow = allData[dateRowIndex];

  let targetCol = -1;
  for (let c = 2; c < headerRow.length; c++) {
    const cellVal = String(headerRow[c]).trim();
    if (!cellVal || !cellVal.includes('/')) continue;
    const parts = cellVal.split('/');
    if (parts.length === 2) {
      const normalized = `2026/${parts[0].trim().padStart(2,'0')}/${parts[1].trim().padStart(2,'0')}`;
      if (normalized === data.dateStr) { targetCol = c + 1; break; }
    }
  }

  if (targetCol === -1) return jsonResponse({ success: false, error: '找不到日期欄位: ' + data.dateStr });

  for (let i = 0; i < allData.length; i++) {
    if (String(allData[i][0]).trim() === data.courseId &&
        String(allData[i][1]).trim() === data.studentName) {
      sheet.getRange(i + 1, targetCol).setValue(data.status);
      return jsonResponse({ success: true });
    }
  }
  return jsonResponse({ success: false, error: '找不到學生或課程' });
}

// ==========================================
// 補課：找 Y 欄有 Make-up | 但 X 欄空白的第一列
// ==========================================
function addMakeup(data) {
  const sheet = SpreadsheetApp.openById(SPRING_SHEET_ID).getSheetByName(ATTENDANCE_DB_NAME);
  const allData = sheet.getDataRange().getValues();

  let targetRow = -1;
  for (let i = 0; i < allData.length; i++) {
    const xVal = String(allData[i][23]).trim();
    const yVal = String(allData[i][24]).trim();
    if (xVal === '' && yVal.startsWith('Make-up |')) { targetRow = i + 1; break; }
  }

  if (targetRow === -1) return jsonResponse({ success: false, error: '找不到可用的補課列，請在試算表新增空列' });

  sheet.getRange(targetRow, 24).setValue(data.studentName);
  if (data.homeBranch) sheet.getRange(targetRow, 26).setValue(data.homeBranch);
  if (data.absenceCourse) sheet.getRange(targetRow, 27).setValue(data.absenceCourse);
  if (data.absenceDate) sheet.getRange(targetRow, 28).setValue(data.absenceDate);
  sheet.getRange(targetRow, 29).setValue(data.makeupCourse);
  sheet.getRange(targetRow, 30).setValue(data.makeupDate);

  if (data.absenceCourse && data.absenceDate) {
    updateAttendance({ courseId: data.absenceCourse, studentName: data.studentName, dateStr: data.absenceDate, status: 'M' });
  }

  return jsonResponse({ success: true, row: targetRow });
}

// ==========================================
// Spring 繳費更新
// ==========================================
function updateSpring(data) {
  const sheet = SpreadsheetApp.openById(SPRING_SHEET_ID).getSheetByName(SPRING_SHEET_NAME);
  if (data.field === 'payment') {
    sheet.getRange(data.row, 56).setValue(data.paid);
    sheet.getRange(data.row, 57).setValue(data.last5);
    sheet.getRange(data.row, 58).setValue(data.payDate);
  }
  return jsonResponse({ success: true });
}

// ==========================================
// Trial 更新
// ==========================================
function updateTrial(data) {
  const sheet = SpreadsheetApp.openById(TRIAL_SHEET_ID).getSheetByName(TRIAL_SHEET_NAME);
  if (data.field === 'payment') {
    sheet.getRange(data.row, 56).setValue(data.paid);
    sheet.getRange(data.row, 57).setValue(data.last5);
    sheet.getRange(data.row, 58).setValue(data.payDate);
  }
  if (data.field === 'notified') sheet.getRange(data.row, 55).setValue(true);
  if (data.field === 'trackStatus') sheet.getRange(data.row, 60).setValue(data.status);
  if (data.field === 'trialInfo') {
    if (data.trialDate1) sheet.getRange(data.row, 29).setValue(data.trialDate1);
    if (data.trialDate2) sheet.getRange(data.row, 32).setValue(data.trialDate2);
    if (data.courseLogicDebate) sheet.getRange(data.row, 30).setValue(data.courseLogicDebate);
    if (data.courseWriting) sheet.getRange(data.row, 31).setValue(data.courseWriting);
    if (data.courseLogicDebate2) sheet.getRange(data.row, 33).setValue(data.courseLogicDebate2);
    if (data.courseWriting2) sheet.getRange(data.row, 34).setValue(data.courseWriting2);
  }
  return jsonResponse({ success: true });
}

// ==========================================
// 工具
// ==========================================
function isMatch(sheetName, query) {
  if (!sheetName || !query) return false;
  return sheetName.toLowerCase().includes(query.toLowerCase());
}

function jsonResponse(data) {
  return ContentService.createTextOutput(JSON.stringify(data)).setMimeType(ContentService.MimeType.JSON);
}
