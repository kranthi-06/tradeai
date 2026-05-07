import easyocr
import cv2
import argparse

def extract_chart_text(image_path, language=['en']):
    print(f"Initializing EasyOCR reader for languages: {language}...")
    # Initialize reader. gpu=True will use CUDA if available, but it will fallback to CPU safely
    reader = easyocr.Reader(language, gpu=True)
    
    print(f"Extracting text from {image_path}...")
    
    # Read image using OpenCV
    img = cv2.imread(image_path)
    if img is None:
        print("Error: Could not load image.")
        return
    
    # Run EasyOCR
    # Detail=1 gives bounding boxes, text, and confidence
    results = reader.readtext(img, detail=1)
    
    extracted_data = []
    
    print("\n--- Extracted Text ---")
    for (bbox, text, prob) in results:
        # We can filter out low confidence results
        if prob > 0.2:
            print(f"[{prob:.2f}] {text}")
            extracted_data.append({"text": text, "bbox": bbox, "confidence": prob})
            
            # Draw bounding box on the image
            (tl, tr, br, bl) = bbox
            tl = (int(tl[0]), int(tl[1]))
            br = (int(br[0]), int(br[1]))
            
            # Green box
            cv2.rectangle(img, tl, br, (0, 255, 0), 2)
            # Text above the box
            cv2.putText(img, text, (tl[0], tl[1] - 10), cv2.FONT_HERSHEY_SIMPLEX, 0.5, (0, 255, 0), 1)

    output_path = "ocr_output.jpg"
    cv2.imwrite(output_path, img)
    print(f"\nSaved visualization to {output_path}")
    
    return extracted_data

if __name__ == "__main__":
    parser = argparse.ArgumentParser(description="Extract text from trading charts using EasyOCR")
    parser.add_argument("--source", type=str, required=True, help="Path to input chart image")
    
    args = parser.parse_args()
    extract_chart_text(args.source)
