import { useEffect, useRef } from "react";

const BUTTON = "rounded-lg px-3 py-1.5 text-sm font-medium transition-colors";

// Asks for a link or image address. An empty address is submitted as "".
export default function AddressDialog({ title, placeholder, value = "", onSubmit, onClose }) {
  const ref = useRef(null);
  useEffect(() => {
    ref.current.showModal();
  }, []);

  return (
    <dialog
      ref={ref}
      onClose={onClose}
      className="m-auto w-96 max-w-[calc(100vw-32px)] rounded-xl border border-[#3a3a3a] bg-[#252525] p-5 text-[#e6e6e6] shadow-xl backdrop:bg-black/50"
    >
      <form
        onSubmit={(e) => {
          e.preventDefault();
          onSubmit(new FormData(e.currentTarget).get("address").trim());
          ref.current.close();
        }}
      >
        <label className="text-sm font-medium">
          {title}
          <input
            name="address"
            autoFocus
            autoComplete="off"
            defaultValue={value}
            placeholder={placeholder}
            className="mt-2 w-full rounded-lg border border-[#4a4a4a] bg-[#191919] px-3 py-2 font-normal outline-none placeholder:text-[#8a8a8a] focus:border-[#2383e2]"
          />
        </label>
        <div className="mt-4 flex justify-end gap-2">
          {value && (
            <button
              type="button"
              onClick={() => {
                onSubmit("");
                ref.current.close();
              }}
              className={`${BUTTON} mr-auto hover:bg-[#3a3a3a]`}
            >
              Remove
            </button>
          )}
          <button
            type="button"
            onClick={() => ref.current.close()}
            className={`${BUTTON} hover:bg-[#3a3a3a]`}
          >
            Cancel
          </button>
          <button className={`${BUTTON} bg-[#2383e2] text-white hover:bg-[#1a6fc4]`}>Save</button>
        </div>
      </form>
    </dialog>
  );
}
