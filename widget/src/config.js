// Default configuration — all values can be overridden via data attributes or EnquiryWidget.init()
var ENQUIRY_DEFAULTS = {
  target: '#enquiry-form',
  apiEndpoint: 'http://localhost:3001/api/enquiry',
  accentColor: '#C4652E',
  title: 'Book Your Event',
  subtitle: 'Tell us about your event and we’ll be in touch within 24 hours.',
  eventTypes: ['Wedding', 'Corporate Event', 'Birthday Party', 'Anniversary', 'Private Dining', 'Product Launch', 'Other'],
  budgetRanges: ['Under £500', '£500–£1,000', '£1,000–£2,500', '£2,500–£5,000', '£5,000–£10,000', '£10,000+'],
  referralSources: ['Google', 'Instagram', 'Facebook', 'Friend or Family', 'Previous Event', 'Other'],
  successMessage: 'Thank you! We’ll be in touch within 24 hours.',
  successSubMessage: 'Check your inbox — we’ve sent a confirmation with your enquiry details.',
  showBranding: false
};
