// How each kind of paper gets out of a printer.
import React from 'react';
import { Grid, Section, Txt } from '../../../ui';

const WAYS = [
  ['From this iPad', "Print finds any printer on the cafe's Wi-Fi that knows AirPrint, and PDF and WhatsApp need no printer at all. The small receipt printer only listens by Bluetooth or cable to the staff phones and the computer, so the iPad does not see it."],
  ['Android staff phone', "Pair the receipt printer once in the phone's own Bluetooth settings. After that Billing in the staff app prints by itself."],
  ['Android tablet in Chrome', 'Install the free app RawBT print service and choose the printer in it once. In Billing on the website press Print with the RawBT printer app.'],
  ['Computer with Bluetooth', "Open Billing on the website in Chrome and choose Print by Bluetooth."],
  ['Computer with the USB cable', "Choose Print with this device's print window, then pick the receipt printer."],
  ['iPhone', 'Safari cannot use Bluetooth printers. Send the bill by WhatsApp, or print it from an Android phone.'],
];
export default function Help() {
  return <Grid min={300}>{WAYS.map(([title, text]) => <Section key={title} title={title}><Txt c="soft">{text}</Txt></Section>)}</Grid>;
}
