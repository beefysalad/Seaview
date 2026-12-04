import { PDFDocument, StandardFonts, rgb } from 'pdf-lib';
import { writeFile, mkdir, copyFile } from 'node:fs/promises';
import { homedir } from 'node:os';
import { join } from 'node:path';

const doc = await PDFDocument.create();
doc.setTitle('Seaview Hotel - Fictional Test Guide');
doc.setSubject('Synthetic hotel information for testing PDF-grounded chatbot answers');
doc.setAuthor('Hotel chatbot test fixture');
const normal = await doc.embedFont(StandardFonts.Helvetica);
const bold = await doc.embedFont(StandardFonts.HelveticaBold);
const ink = rgb(0.07, 0.14, 0.24), muted = rgb(0.32, 0.38, 0.46), accent = rgb(0.13, 0.32, 0.62);
const pages = [
  { title: 'Arrival & guest services', sections: [
    ['About this guide', 'This is a fictional Seaview Hotel created only for software testing. All hotel details, prices and policies in this guide are invented. They do not describe a real property. Test edition 1.0.'],
    ['Check-in and check-out', 'Check-in begins at 3:00 pm. Check-out is by 11:00 am. The front desk is staffed 24 hours a day. Guests arriving after midnight can check in at the front desk. All hours in this guide are local hotel time.'],
    ['Early arrival and late departure', 'Early check-in depends on room availability and cannot be guaranteed. Guests may leave luggage with the front desk free of charge before check-in or after check-out. Late check-out until 2:00 pm costs USD 25 per room and is subject to availability.'],
    ['Reservations and cancellation', 'A reservation may be canceled without charge at least 48 hours before the scheduled 3:00 pm check-in time. Later cancellations and no-shows incur a charge equal to the first night of the booked room.'],
    ['Hotel contact', 'For this fictional test property, the contact email is welcome@seaview-hotel.example. The .example address is a test address and does not receive messages.'],
  ]},
  { title: 'Rooms & prices', sections: [
    ['How rates work', 'All prices are in US dollars (USD). Room rates are per room, per night, and include taxes. Breakfast is not included in any room rate. Rates in this test guide are fixed; it does not provide live room availability.'],
    ['Standard Room', 'USD 129 per night. One queen bed. Maximum occupancy: two guests. Room size: 24 square meters.'],
    ['Deluxe Room', 'USD 179 per night. One king bed and one single sofa bed. Maximum occupancy: three guests. Room size: 32 square meters.'],
    ['Family Suite', 'USD 249 per night. One king bed and two single beds. Maximum occupancy: four guests. Room size: 48 square meters.'],
    ['Included in every room', 'Every room includes complimentary Wi-Fi, air conditioning, a private bathroom, a work desk, a kettle and an in-room safe. Daily housekeeping is included.'],
    ['Accessibility and extra beds', 'Two Standard Rooms have step-free access, wider doorways and roll-in showers. Guests must request an accessible room when booking; availability must be confirmed by the front desk. Extra beds are not available. Baby cots are available free of charge on request, subject to availability.'],
    ['Smoking policy', 'All guest rooms and indoor public areas are non-smoking. Smoking is permitted only in the designated outdoor courtyard area.'],
  ]},
  { title: 'Dining & facilities', sections: [
    ['Breakfast', 'Breakfast is served in the Lantern Restaurant. Monday through Friday: 6:30 am to 10:00 am. Saturday and Sunday: 7:00 am to 10:30 am. The price is USD 14 per adult and USD 7 per child aged 6 to 12. Children under 6 eat breakfast free.'],
    ['Dinner', 'The Lantern Restaurant serves dinner daily from 6:00 pm to 9:30 pm. Vegetarian dishes are marked on the menu. Dinner prices are listed on the restaurant menu, which is not part of this guide.'],
    ['Swimming pool', 'The outdoor swimming pool is open daily from 7:00 am to 9:00 pm. Pool access and pool towels are complimentary for hotel guests. Children under 12 must be accompanied by an adult.'],
    ['Fitness room', 'The fitness room is open daily from 6:00 am to 10:00 pm. Use is complimentary for hotel guests aged 16 or older.'],
    ['Parking', 'On-site self-parking costs USD 12 per vehicle, per night. Parking spaces are available on a first-come, first-served basis and cannot be reserved.'],
    ['Wi-Fi and laundry', 'Complimentary Wi-Fi is available in guest rooms and the lobby. Guests receive the network name and password at check-in. A self-service laundry room is open from 8:00 am to 8:00 pm. A wash costs USD 4, a drying cycle costs USD 3, and detergent is included in the wash price.'],
  ]},
];
function wrap(text, size, width) {
  const lines = []; let line = '';
  for (const word of text.split(/\s+/)) {
    const candidate = line ? `${line} ${word}` : word;
    if (normal.widthOfTextAtSize(candidate, size) > width && line) { lines.push(line); line = word; } else line = candidate;
  }
  if (line) lines.push(line);
  return lines;
}
for (const [index, content] of pages.entries()) {
  const page = doc.addPage([595.28, 841.89]);
  page.drawText('SEAVIEW HOTEL', { x: 48, y: 786, size: 11, font: bold, color: accent });
  page.drawText(content.title, { x: 48, y: 747, size: 26, font: bold, color: ink });
  page.drawLine({ start: { x: 48, y: 727 }, end: { x: 547, y: 727 }, thickness: 1, color: rgb(0.82, 0.86, 0.91) });
  let y = 698;
  for (const [heading, text] of content.sections) {
    page.drawText(heading, { x: 48, y, size: 12, font: bold, color: ink }); y -= 20;
    for (const line of wrap(text, 10.5, 499)) { page.drawText(line, { x: 48, y, size: 10.5, font: normal, color: ink }); y -= 15; }
    y -= 17;
  }
  if (y < 70) throw new Error(`Page ${index + 1} exceeds the safe content area`);
  page.drawLine({ start: { x: 48, y: 57 }, end: { x: 547, y: 57 }, thickness: 1, color: rgb(0.82, 0.86, 0.91) });
  page.drawText('FICTIONAL TEST DATA  |  Edition 1.0  |  Not a real hotel guide', { x: 48, y: 39, size: 8, font: normal, color: muted });
  page.drawText(`${index + 1} / ${pages.length}`, { x: 523, y: 39, size: 8, font: normal, color: muted });
}
await mkdir('test-data', { recursive: true });
const path = 'test-data/seaview-hotel-test-guide.pdf';
await writeFile(path, await doc.save());
const downloads = join(homedir(), 'Downloads', 'Seaview Hotel - Fictional Test Guide.pdf');
await copyFile(path, downloads);
console.log(`Created ${path} and ${downloads} (${pages.length} pages).`);
